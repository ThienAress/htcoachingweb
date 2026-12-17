import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB,
  TEST_JWT_SECRET, withAuth,
} from "../../__tests__/setup.js";
import { protect } from "../../middlewares/auth.middleware.js";
import { optionalAuth } from "../../middlewares/optionalAuth.js";
import AuthSession from "../../models/AuthSession.js";
import User from "../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";
import authRoutes from "../../routes/auth.routes.js";
import { createAuthSession } from "../../services/authSession.service.js";
import { safeLog } from "../../utils/safeLogger.js";

const path = "/api/auth/sessions";
const idOf = (session) => jwt.decode(session.accessToken).sid;
const list = (session) => withAuth(request(app).get(path), session.accessToken);
const revoke = (session, id) => withAuth(request(app).delete(id ? path + "/" + id : path), session.accessToken);
const record = (session) => AuthSession.findById(idOf(session)).select("+tokenDigest").lean();
const revokeCount = () => getMetricsSnapshot().counters["auth.sessions_revoked"];
const refresh = (session) => request(app).post("/api/auth/refresh")
  .set("Cookie", ["refreshToken=" + session.refreshToken, "csrfToken=test"])
  .set("X-CSRF-Token", "test");
const oldAccess = (user) => ({
  accessToken: jwt.sign({ id: user.id }, TEST_JWT_SECRET, { algorithm: "HS256", expiresIn: "1m" }),
});
let app;

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/auth", authRoutes);
  for (const guard of [protect, optionalAuth]) {
    app.get("/" + guard.name, guard, (req, res) => res.json({ keys: Object.keys(req.user).sort() }));
  }
});

afterEach(async () => {
  vi.restoreAllMocks();
  resetMetricsForTests();
  await clearCollections();
});
afterAll(teardownTestDB);

async function makeLegacy(user) {
  await User.updateOne({ _id: user._id }, { $set: {
    refreshToken: crypto.randomBytes(32).toString("hex"),
    refreshSession: {
      familyId: crypto.randomUUID(), currentJti: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 60000), revokedAt: null,
    },
  } });
}

describe("thiết bị đăng nhập", () => {
  it("chỉ trả sáu trường của phiên đang hoạt động, mới nhất trước", async () => {
    const current = await createTestUser();
    const other = await createAuthSession(current.user, { userAgent: "Windows Chrome/100.1" });
    await createTestUser({ email: "other@example.invalid" });
    for (const field of ["revokedAt", "idleExpiresAt", "absoluteExpiresAt"]) {
      const inactive = await createAuthSession(current.user);
      await AuthSession.updateOne({ _id: idOf(inactive) }, { $set: { [field]: new Date(0) } });
    }
    await AuthSession.updateOne({ _id: idOf(current) }, { $set: { lastUsedAt: new Date(0) } });
    const result = await list(current);
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
    const sessions = result.body.data.sessions;
    expect(sessions).toHaveLength(2);
    for (const [index, login] of [other, current].entries()) {
      const stored = await record(login);
      const json = JSON.stringify(result.body);
      for (const secret of [stored.familyId, stored.currentJti, stored.tokenDigest, current.user.id]) {
        expect(json.includes(secret)).toBe(false);
      }
      expect(sessions[index]).toEqual({
        id: idOf(login), clientType: "web", current: login === current,
        deviceLabel: index === 0 ? "Chrome · Windows" : null,
        createdAt: stored.createdAt.toISOString(), lastUsedAt: stored.lastUsedAt.toISOString(),
      });
    }
    for (const guard of [protect, optionalAuth]) {
      const response = await withAuth(request(app).get("/" + guard.name), current.accessToken);
      expect(response.body.keys).toEqual(["id", "role"]);
    }
  });

  it("thu hồi một thiết bị, vô hiệu hóa cả access và refresh ngay", async () => {
    const log = vi.spyOn(safeLog, "security").mockImplementation(() => {});
    const current = await createTestUser();
    const other = await createAuthSession(current.user);
    const before = await record(other);
    const result = await revoke(current, idOf(other));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ success: true, data: { revoked: true } });
    const after = await record(other);
    expect(after.revokeReason).toBe("logout_others");
    expect(after.tokenDigest === before.tokenDigest).toBe(false);
    expect((await list(other)).status).toBe(401);
    expect((await refresh(other)).status).toBe(403);
    expect((await list(current)).status).toBe(200);
    expect(log).toHaveBeenCalledWith("auth.sessions_revoked", { scope: "one", count: 1 });
    expect(revokeCount()).toBe(1);
  });

  it("trả cùng một lỗi cho phiên ngoài quyền, không tồn tại, hết hạn hoặc đã thu hồi", async () => {
    const current = await createTestUser();
    const stranger = await createTestUser({ email: "another@example.invalid" });
    const other = await createAuthSession(current.user);
    const expired = await createAuthSession(current.user);
    await AuthSession.updateOne({ _id: idOf(expired) }, { $set: { idleExpiresAt: new Date(0) } });
    await revoke(current, idOf(other));
    const missing = await revoke(current, String(new mongoose.Types.ObjectId()));
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ success: false, code: "SESSION_NOT_FOUND" });
    for (const login of [stranger, other, expired]) {
      const result = await revoke(current, idOf(login));
      expect(result.status).toBe(404);
      expect(result.body).toEqual(missing.body);
    }
    expect((await list(stranger)).status).toBe(200);
    expect((await record(expired)).revokedAt).toBeNull();
  });

  it("chặn mã sai và thiết bị hiện tại, kể cả ObjectId viết hoa", async () => {
    const current = await createTestUser();
    const bad = await revoke(current, "bogus");
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ success: false, code: expect.any(String), message: expect.any(String) });
    for (const id of [idOf(current), idOf(current).toUpperCase()]) {
      const result = await revoke(current, id);
      expect(result.status).toBe(409);
      expect(result.body.code).toBe("CURRENT_SESSION_REVOKE_FORBIDDEN");
    }
    expect((await list(current)).status).toBe(200);
  });

  it("thu hồi mọi phiên khác kể cả phiên cũ, giữ đúng thiết bị và tài khoản khác", async () => {
    const log = vi.spyOn(safeLog, "security").mockImplementation(() => {});
    const current = await createTestUser();
    const stranger = await createTestUser({ email: "stranger@example.invalid" });
    const others = [await createAuthSession(current.user), await createAuthSession(current.user)];
    await makeLegacy(current.user);
    const result = await revoke(current);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ success: true, data: { revokedCount: 3 } });
    expect(log).toHaveBeenCalledWith("auth.sessions_revoked", { scope: "others", count: 3 });
    expect(revokeCount()).toBe(3);
    for (const login of others) {
      expect((await list(login)).status).toBe(401);
      expect((await refresh(login)).status).toBe(403);
    }
    const legacy = await User.findById(current.user.id).select("+refreshSession +refreshToken");
    expect(legacy.refreshSession.revokeReason).toBe("logout");
    expect(legacy.refreshToken).toBeNull();
    expect((await revoke(current)).body.data.revokedCount).toBe(0);
    expect((await refresh(current)).status).toBe(200);
    expect((await refresh(stranger)).status).toBe(200);
  });

  it("yêu cầu làm mới phiên thiếu sid trước khi thu hồi hàng loạt", async () => {
    const current = await createTestUser();
    await makeLegacy(current.user);
    const result = await revoke(oldAccess(current.user));
    expect(result.status).toBe(401);
    expect(result.body.code).toBe("SESSION_INVALID");
    expect((await list(current)).status).toBe(200);
    const user = await User.findById(current.user.id).select("+refreshSession");
    expect(user.refreshSession.revokedAt).toBeNull();
  });

  it("hoàn tác việc thu hồi phiên cũ nếu không thể ghi các phiên còn lại", async () => {
    const current = await createTestUser();
    const other = await createAuthSession(current.user);
    await makeLegacy(current.user);
    vi.spyOn(safeLog, "error").mockImplementation(() => {});
    vi.spyOn(AuthSession, "updateMany").mockRejectedValueOnce(new Error("write failed"));
    const result = await revoke(current);
    expect(result.status).toBe(500);
    expect(result.body.message).not.toContain("write failed");
    expect((await list(other)).status).toBe(200);
    const user = await User.findById(current.user.id).select("+refreshSession");
    expect(user.refreshSession.revokedAt).toBeNull();
    expect(revokeCount()).toBe(0);
  });

  it("giới hạn 20 phiên kể cả khi dữ liệu cũ vượt mức thông thường", async () => {
    const current = await createTestUser();
    const source = await record(current);
    await AuthSession.insertMany(Array.from({ length: 22 }, (_, index) => ({
      ...source,
      _id: new mongoose.Types.ObjectId(),
      familyId: crypto.randomUUID(),
      currentJti: crypto.randomUUID(),
      lastUsedAt: new Date(index),
    })));
    const result = await list(current);
    expect(result.body.data.sessions).toHaveLength(20);
    expect(result.body.data.sessions.at(-1).lastUsedAt).toBe(new Date(3).toISOString());
  });

  it("yêu cầu đăng nhập và CSRF cho cả hai thao tác", async () => {
    const current = await createTestUser();
    const other = await createAuthSession(current.user);
    expect((await request(app).get(path)).status).toBe(401);
    for (const url of [path, path + "/" + idOf(other)]) {
      expect((await request(app).delete(url)).status).toBe(401);
      const result = await request(app).delete(url).set("Cookie", ["accessToken=" + current.accessToken]);
      expect(result.status).toBe(403);
      expect(result.body.code).toBe("CSRF_TOKEN_MISSING");
    }
    expect((await list(other)).status).toBe(200);
  });
});
