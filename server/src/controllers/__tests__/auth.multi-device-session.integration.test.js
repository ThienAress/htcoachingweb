import crypto from "node:crypto";

import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  TEST_REFRESH_SECRET,
  withAuth,
} from "../../__tests__/setup.js";
import { protect } from "../../middlewares/auth.middleware.js";
import AuthSession from "../../models/AuthSession.js";
import User from "../../models/User.js";
import { resetMetricsForTests } from "../../observability/metrics.js";
import authRoutes from "../../routes/auth.routes.js";
import { createAuthSession, revokeAuthSession } from "../../services/authSession.service.js";

let app;
let sessions;

beforeAll(async () => {
  await setupTestDB();
  await AuthSession.init();
  sessions = AuthSession.collection;
  // Mô phỏng giai đoạn Expand trước khi triển khai các index trên production.
  await sessions.dropIndexes();
  app = createTestApp();
  app.use("/api/auth", authRoutes);
  app.get("/private", protect, (_req, res) => res.sendStatus(200));
});

afterEach(async () => {
  vi.restoreAllMocks();
  resetMetricsForTests();
  await clearCollections();
});

afterAll(teardownTestDB);

const post = (action, token) => {
  const csrf = crypto.randomUUID();
  return request(app)
    .post(`/api/auth/${action}`)
    .set("Cookie", [`refreshToken=${token}`, `csrfToken=${csrf}`])
    .set("X-CSRF-Token", csrf);
};

const refresh = (token) => post("refresh", token);
const access = (token) => withAuth(request(app).get("/private"), token);
const readCookie = (response, name) => response.headers["set-cookie"]
  ?.find((cookie) => cookie.startsWith(name + "="))
  ?.split(";", 1)[0].slice(name.length + 1);

const digest = (token) => crypto.createHmac("sha256", TEST_REFRESH_SECRET)
  .update("htcoaching.refresh-token.v1\0")
  .update(token)
  .digest("hex");

async function storeLegacy(user, token, overrides = {}) {
  const { familyId, jti, exp } = jwt.decode(token);
  const refreshSession = {
    familyId,
    currentJti: jti,
    expiresAt: new Date(exp * 1000),
    revokedAt: null,
    ...overrides,
  };
  await User.updateOne({ _id: user._id }, { $set: { refreshToken: digest(token), refreshSession } });
  return refreshSession;
}

async function legacyLogin(overrides) {
  const user = await User.create({ name: "Legacy", email: "legacy@example.com", role: "user" });
  const token = jwt.sign(
    { id: user._id, familyId: crypto.randomUUID() },
    TEST_REFRESH_SECRET,
    { algorithm: "HS256", jwtid: crypto.randomUUID(), expiresIn: "1h" },
  );
  const session = await storeLegacy(user, token, overrides);
  return { user, token, session };
}

const readLegacy = (user) => User.findById(user._id).select("+refreshToken +refreshSession").lean();

describe("independent web sessions", () => {
  it("rotates two browser sessions independently and invalidates only the logged-out browser", async () => {
    const first = await createTestUser();
    const second = await createAuthSession(first.user);
    const a = await refresh(first.refreshToken);
    const b = await refresh(second.refreshToken);
    expect([a.status, b.status]).toEqual([200, 200]);
    const aAccess = readCookie(a, "accessToken");
    const bAccess = readCookie(b, "accessToken");
    expect(jwt.decode(aAccess).sid).toEqual(expect.any(String));
    expect(jwt.decode(aAccess).sid === jwt.decode(bAccess).sid).toBe(false);
    expect((await access(aAccess)).status).toBe(200);
    expect((await post("logout", readCookie(a, "refreshToken"))).status).toBe(200);
    for (const token of [first.accessToken, aAccess]) {
      const denied = await access(token);
      expect(denied.status).toBe(401);
      expect(denied.body.code).toBe("SESSION_INVALID");
    }
    expect((await access(bAccess)).status).toBe(200);
    expect((await refresh(readCookie(a, "refreshToken"))).status).toBe(403);
    expect((await refresh(readCookie(b, "refreshToken"))).status).toBe(200);
  });

  it("persists only the domain-separated HMAC and fixed web deadlines", async () => {
    const { user, accessToken, refreshToken } = await createTestUser();
    const session = await sessions.findOne({ userId: user._id });
    expect(Boolean(session)).toBe(true);
    expect(session.clientType).toBe("web");
    expect(session.deviceLabel).toBeNull();
    expect(session.tokenDigest === digest(refreshToken)).toBe(true);
    expect(session._id.toString() === jwt.decode(accessToken).sid).toBe(true);
    expect(session.absoluteExpiresAt.getTime()).toBe(jwt.decode(refreshToken).exp * 1000);
    expect(session.idleExpiresAt).toEqual(session.absoluteExpiresAt);
    const stored = await readLegacy(user);
    expect(stored.refreshToken).toBeNull();
    expect(stored.refreshSession).toBeUndefined();
    const response = await refresh(refreshToken);
    expect(response.status).toBe(200);
    const next = await sessions.findOne({ _id: session._id });
    expect(next.tokenDigest === digest(readCookie(response, "refreshToken"))).toBe(true);
    expect(next.lastUsedAt.getTime()).toBeGreaterThanOrEqual(session.lastUsedAt.getTime());
    expect(next.absoluteExpiresAt).toEqual(session.absoluteExpiresAt);
    expect(next.idleExpiresAt).toEqual(session.idleExpiresAt);
    const body = JSON.stringify(response.body);
    for (const value of [refreshToken, next.familyId, next.currentJti, next.tokenDigest,
      readCookie(response, "accessToken"), readCookie(response, "refreshToken")]) {
      expect(body.includes(value)).toBe(false);
    }
  });

  it("evicts by last use, keeping ten usable browsers including the new one", async () => {
    const first = await createTestUser();
    const tokens = [first.refreshToken];
    for (let i = 1; i < 10; i++) {
      tokens.push((await createAuthSession(first.user)).refreshToken);
    }
    const oldest = tokens.splice(4, 1)[0];
    const { familyId } = jwt.decode(oldest);
    await sessions.updateOne({ familyId }, { $set: { lastUsedAt: new Date(Date.now() - 60_000) } });
    tokens.push((await createAuthSession(first.user)).refreshToken);
    expect(await sessions.countDocuments({ userId: first.user._id, revokedAt: null })).toBe(10);
    expect((await sessions.findOne({ familyId })).revokeReason).toBe("session_limit");
    expect((await refresh(oldest)).status).toBe(403);
    for (const token of tokens) expect((await refresh(token)).status).toBe(200);
  });

  it("keeps exactly ten active sessions after simultaneous logins", async () => {
    const { user } = await createTestUser();
    await Promise.all(Array.from({ length: 12 }, () => createAuthSession(user)));
    expect(await sessions.countDocuments({ userId: user._id, revokedAt: null })).toBe(10);
    expect(await sessions.countDocuments({ userId: user._id, revokeReason: "session_limit" })).toBe(3);
  });

  it("revokes on logout even after the signed refresh token expires", async () => {
    const { user, refreshToken } = await createTestUser();
    const { familyId, jti } = jwt.decode(refreshToken);
    const expired = jwt.sign({ id: user._id, familyId, jti }, TEST_REFRESH_SECRET, { expiresIn: -1 });
    expect(await revokeAuthSession(expired)).toBe(true);
    expect(await revokeAuthSession(expired)).toBe(false);
    expect((await sessions.findOne({ familyId })).revokeReason).toBe("logout");
    expect((await refresh(refreshToken)).status).toBe(403);
  });

  it.each(["revokedAt", "absoluteExpiresAt", "idleExpiresAt"])(
    "keeps the new record authoritative when %s disallows refresh",
    async (field) => {
      const { user, refreshToken } = await createTestUser();
      const { familyId } = await storeLegacy(user, refreshToken);
      await sessions.updateOne({ familyId }, { $set: { [field]: new Date(Date.now() - 1000) } });
      expect((await refresh(refreshToken)).status).toBe(403);
      expect((await readLegacy(user)).refreshToken === digest(refreshToken)).toBe(true);
    },
  );

  it("rejects a missing user and a session belonging to a different user", async () => {
    const first = await createTestUser();
    const second = await createTestUser({ email: "other@example.com" });
    await sessions.updateOne({ userId: first.user._id }, { $set: { userId: second.user._id } });
    expect((await refresh(first.refreshToken)).status).toBe(403);
    expect(await revokeAuthSession(first.refreshToken)).toBe(false);
    await User.deleteOne({ _id: second.user._id });
    expect((await refresh(second.refreshToken)).status).toBe(403);
  });

  it("revokes a family when only the digest differs", async () => {
    const { user, refreshToken } = await createTestUser();
    await sessions.updateOne({ userId: user._id }, { $set: { tokenDigest: "a".repeat(64) } });
    expect((await refresh(refreshToken)).status).toBe(403);
    expect((await sessions.findOne({ userId: user._id })).revokeReason).toBe("reuse");
  });
});

describe("legacy refresh migration", () => {
  it("preserves a legacy browser on login, migrates once and detects reuse across migration", async () => {
    const { user, token, session } = await legacyLogin();
    const other = await createAuthSession(user);
    const old = await readLegacy(user);
    expect(old.refreshSession?.familyId === session.familyId).toBe(true);
    expect(old.refreshToken === digest(token)).toBe(true);
    const response = await refresh(token);
    expect(response.status).toBe(200);
    const cleared = await readLegacy(user);
    expect(cleared.refreshToken).toBeNull();
    expect(cleared.refreshSession).toBeUndefined();
    const successor = readCookie(response, "refreshToken");
    const migrated = await sessions.findOne({ familyId: session.familyId });
    expect(migrated.absoluteExpiresAt).toEqual(session.expiresAt);
    expect(migrated.idleExpiresAt).toEqual(session.expiresAt);
    expect(migrated.currentJti === jwt.decode(successor).jti).toBe(true);
    expect(migrated.tokenDigest === digest(successor)).toBe(true);
    expect(jwt.decode(successor).exp * 1000).toBe(session.expiresAt.getTime());
    expect(jwt.decode(readCookie(response, "accessToken")).sid === String(migrated._id)).toBe(true);
    expect((await refresh(token)).status).toBe(403);
    expect((await sessions.findOne({ _id: migrated._id })).revokeReason).toBe("reuse");
    expect((await refresh(successor)).status).toBe(403);
    expect((await refresh(other.refreshToken)).status).toBe(200);
  });

  it.each(["revokedAt", "expiresAt"])("rejects a legacy session with past %s", async (field) => {
    const { token } = await legacyLogin({ [field]: new Date(Date.now() - 1000) });
    expect((await refresh(token)).status).toBe(403);
    expect(await sessions.countDocuments()).toBe(0);
  });

  it("revokes a mismatched legacy family without migrating it", async () => {
    const { user, token } = await legacyLogin({ currentJti: crypto.randomUUID() });
    expect((await refresh(token)).status).toBe(403);
    expect((await readLegacy(user)).refreshSession.revokeReason).toBe("reuse");
    expect(await sessions.countDocuments()).toBe(0);
  });

  it("removes the legacy verifier even when creating its successor fails", async () => {
    const { user, token } = await legacyLogin();
    vi.spyOn(AuthSession, "create").mockRejectedValueOnce(new Error("simulated write failure"));
    expect((await refresh(token)).status).toBe(403);
    const stored = await readLegacy(user);
    expect(stored.refreshToken).toBeNull();
    expect(stored.refreshSession).toBeUndefined();
    expect(await sessions.countDocuments()).toBe(0);
    expect((await refresh(token)).status).toBe(403);
  });

  it("hides both legacy fields even when they still contain data", async () => {
    const { user } = await legacyLogin();
    const stored = await User.findById(user._id).lean();
    expect(stored.refreshToken).toBeUndefined();
    expect(stored.refreshSession).toBeUndefined();
    const explicit = await readLegacy(user);
    expect(Boolean(explicit.refreshToken && explicit.refreshSession.familyId)).toBe(true);
  });

  it("revokes the legacy session on logout", async () => {
    const { user, token } = await legacyLogin();
    expect(await revokeAuthSession(token)).toBe(true);
    expect((await readLegacy(user)).refreshSession.revokeReason).toBe("logout");
    expect((await refresh(token)).status).toBe(403);
    expect(await sessions.countDocuments()).toBe(0);
  });

  it("allows at most one concurrent migration and revokes the successor on reuse", async () => {
    const { token, session } = await legacyLogin();
    const responses = await Promise.all([refresh(token), refresh(token)]);
    expect(responses.map((res) => res.status).sort()).toEqual([200, 403]);
    const filter = { familyId: session.familyId };
    expect(await sessions.countDocuments(filter)).toBe(1);
    expect((await sessions.findOne(filter)).revokeReason).toBe("reuse");
    const winner = responses.find((res) => res.status === 200);
    expect((await refresh(readCookie(winner, "refreshToken"))).status).toBe(403);
  });
});
