import { createPublicKey, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCollections, setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import { createProviders } from "../../__tests__/providerAuthFixtures.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import User from "../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";
import { exchangeAppleToken, revokeAppleToken } from "../appleToken.service.js";
import { createProviderIdVerifier } from "../providerIdToken.service.js";

let providers;
let identity;
const makeIdentity = async (subject) => {
  const user = await User.create({ email: randomUUID() + "@example.invalid", name: "Học viên" });
  return AuthIdentity.create({ userId: user.id, provider: "apple", subject });
};
const readToken = async (record) => {
  const stored = await AuthIdentity.findById(record.id).select("+appleRefreshToken").lean();
  return stored?.appleRefreshToken;
};
const failedExchanges = () => getMetricsSnapshot().counters["auth.apple_token_exchange_failed"];
const options = (fetchImpl) => {
  const { env, rawNonce, fetchKeys } = providers;
  const { verifyAppleIdToken } = createProviderIdVerifier({ env, fetchImpl: fetchKeys });
  return { env, rawNonce, fetchImpl, verifyAppleIdToken };
};

beforeAll(async () => {
  providers = createProviders();
  await setupTestDB();
  await AuthIdentity.init();
});
beforeEach(async () => { identity = await makeIdentity(providers.claims("apple").sub); });
afterEach(async () => {
  await clearCollections();
  resetMetricsForTests();
});
afterAll(teardownTestDB);

describe("đổi và thu hồi mã Apple", () => {
  it("ký ES256 đúng đối tượng, lưu mã hóa GCM với IV mới và giải mã khi thu hồi", async () => {
    const { env, appleToken } = providers;
    const code = randomUUID();
    const refresh = randomUUID();
    const publicKey = createPublicKey(env.APPLE_PRIVATE_KEY);
    const observations = [];
    const fetchImpl = async (url, init) => {
      const form = new URLSearchParams(init.body);
      const decoded = jwt.verify(form.get("client_secret"), publicKey, {
        complete: true, algorithms: ["ES256"], audience: "https://appleid.apple.com",
        issuer: env.APPLE_TEAM_ID, subject: env.APPLE_BUNDLE_ID,
      });
      const exchange = url === "https://appleid.apple.com/auth/token";
      const revoke = url === "https://appleid.apple.com/auth/revoke";
      observations.push({
        post: init.method === "POST" && init.redirect === "error" && init.signal instanceof AbortSignal,
        form: init.headers["Content-Type"] === "application/x-www-form-urlencoded",
        valid: form.get("client_id") === env.APPLE_BUNDLE_ID && decoded.header.kid === env.APPLE_KEY_ID &&
          decoded.payload.exp - decoded.payload.iat <= 300,
        exchange: exchange && form.get("grant_type") === "authorization_code" && form.get("code") === code,
        revoke: revoke && form.get("token_type_hint") === "refresh_token" && form.get("token") === refresh,
      });
      return exchange ? Response.json({ refresh_token: refresh, id_token: appleToken() }) : new Response(null);
    };
    const deps = options(fetchImpl);
    await exchangeAppleToken(identity, code, deps);
    const first = await readToken(identity);
    expect(Boolean(first)).toBe(true);
    expect(Object.keys(first).sort()).toEqual(["data", "iv", "tag"]);
    expect(Buffer.from(first.iv, "base64").length).toBe(12);
    expect(Buffer.from(first.tag, "base64").length).toBe(16);
    expect((await AuthIdentity.findById(identity.id)).appleRefreshToken).toBeUndefined();
    const stored = JSON.stringify(await AuthIdentity.collection.findOne({ _id: identity._id }));
    expect(stored.includes(refresh) || stored.includes(code)).toBe(false);
    await exchangeAppleToken(identity, code, deps);
    const second = await readToken(identity);
    expect(first.iv !== second.iv && first.data !== second.data).toBe(true);
    expect(await revokeAppleToken(identity, deps)).toBe(true);
    const common = { post: true, form: true, valid: true };
    expect(observations).toEqual([
      { ...common, exchange: true, revoke: false }, { ...common, exchange: true, revoke: false },
      { ...common, exchange: false, revoke: true },
    ]);
    expect(failedExchanges()).toBe(0);
  });

  it("không ghi token trả về cho danh tính khác hoặc đã bị xóa", async () => {
    const fetchImpl = async () => Response.json({
      refresh_token: randomUUID(), id_token: providers.appleToken({ sub: randomUUID() }),
    });
    await exchangeAppleToken(identity, randomUUID(), options(fetchImpl));
    expect(await readToken(identity)).toBeUndefined();
    await AuthIdentity.deleteOne({ _id: identity.id });
    await exchangeAppleToken(identity, randomUUID(), options(async () => Response.json({ refresh_token: randomUUID() })));
    expect(await AuthIdentity.countDocuments()).toBe(0);
    expect(failedExchanges()).toBe(2);
  });

  it("bỏ qua khi thiếu mã, giữ bản cũ và đếm lỗi khi Apple từ chối hoặc ngắt kết nối", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ refresh_token: randomUUID() }));
    const deps = options(fetchImpl);
    await exchangeAppleToken(identity, undefined, deps);
    expect(fetchImpl.mock.calls.length).toBe(0);
    expect(await revokeAppleToken(identity, deps)).toBe(false);
    await exchangeAppleToken(identity, randomUUID(), deps);
    const token = await readToken(identity);
    expect(Boolean(token)).toBe(true);
    for (const response of [
      async () => new Response(null, { status: 400 }),
      async () => { throw new Error("Connection unavailable"); },
      async () => Response.json({}),
      async () => Response.json({ refresh_token: "" }),
    ]) {
      await exchangeAppleToken(identity, randomUUID(), options(response));
      expect((await readToken(identity)).data === token.data).toBe(true);
    }
    expect(failedExchanges()).toBe(4);
  });

  it("không gửi bản mã bị sửa hoặc tráo giữa hai tài khoản", async () => {
    const deps = options(async () => Response.json({ refresh_token: randomUUID() }));
    await exchangeAppleToken(identity, randomUUID(), deps);
    const encrypted = await readToken(identity);
    const other = await makeIdentity(randomUUID());
    await AuthIdentity.updateOne({ _id: other.id }, { appleRefreshToken: encrypted });
    await AuthIdentity.updateOne({ _id: identity.id }, { "appleRefreshToken.data": randomUUID() });
    const fetchImpl = vi.fn();
    for (const record of [identity, other]) {
      await expect(revokeAppleToken(record, options(fetchImpl))).rejects.toThrow("Apple revocation failed");
    }
    expect(fetchImpl.mock.calls.length).toBe(0);
  });
});
