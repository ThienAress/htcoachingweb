import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createProviders, signingKeys } from "../../__tests__/providerAuthFixtures.js";
import { createProviderIdVerifier } from "../providerIdToken.service.js";

let fixtures;
beforeAll(() => { fixtures = createProviders(); });
afterEach(() => vi.useRealTimers());

const verifier = (fetchImpl = fixtures.fetchKeys, env = fixtures.env) => createProviderIdVerifier({ fetchImpl, env });
const rejected = async (promise) => {
  const error = await promise.then(() => null, (failure) => failure);
  expect(error).toMatchObject({ status: 401, code: "IDENTITY_INVALID", expose: true });
  expect(error.message).toBe("Không thể xác minh tài khoản. Vui lòng đăng nhập lại.");
};

describe("xác minh đăng nhập native", () => {
  it("chỉ chuyển các trường hồ sơ đã xác thực, phân tách hai bộ khóa dù trùng kid", async () => {
    const fetchImpl = vi.fn(fixtures.fetchKeys);
    const id = verifier(fetchImpl);
    const { googleToken, appleToken, env, rawNonce } = fixtures;
    for (const aud of [env.GOOGLE_CLIENT_ID, env.GOOGLE_IOS_CLIENT_ID, env.GOOGLE_ANDROID_CLIENT_ID]) {
      const profile = await id.verifyGoogleIdToken(googleToken({
        aud, iss: "accounts.google.com", hd: "example.invalid", role: "admin",
      }), rawNonce);
      expect(Object.keys(profile).sort()).toEqual([
        "avatar", "email", "emailVerified", "hostedDomain", "name", "provider", "subject",
      ]);
      expect(profile.subject === fixtures.claims("google").sub && profile.emailVerified).toBe(true);
      expect(profile.hostedDomain).toBe("example.invalid");
    }
    const apple = await id.verifyAppleIdToken(appleToken(), rawNonce);
    expect(apple.provider).toBe("apple");
    expect(apple.emailVerified).toBe(true);
    const linked = await id.verifyAppleIdToken(appleToken({ email: undefined, email_verified: undefined }), rawNonce);
    expect(linked.email).toBeUndefined();
    expect(fetchImpl.mock.calls.length).toBe(2);
    expect(fetchImpl.mock.calls.every(([, init]) => init.redirect === "error" && init.signal instanceof AbortSignal))
      .toBe(true);
  });

  it.each(["google", "apple"])("từ chối chữ ký và các claim sai của %s", async (provider) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const id = verifier();
    const { rawNonce, claims, google, apple } = fixtures;
    const isGoogle = provider === "google";
    const verify = isGoogle ? id.verifyGoogleIdToken : id.verifyAppleIdToken;
    const sign = isGoogle ? fixtures.googleToken : fixtures.appleToken;
    const other = isGoogle ? apple : google;
    const now = Math.floor(Date.now() / 1000);
    await rejected(verify(other.sign(claims(provider)), rawNonce));
    await rejected(verify("invalid", rawNonce));
    await rejected(verify(jwt.sign(claims(provider), randomUUID(), { keyid: other.jwk.kid }), rawNonce));
    for (const overrides of [
      { iss: "https://example.invalid" }, { aud: "other" }, { aud: [claims(provider).aud] },
      { iat: now - 200, exp: now - 61 }, { exp: undefined }, { iat: now + 61 },
      { email_verified: false }, { email_verified: "false" }, { email: "invalid" },
      { nonce: undefined }, { nonce: "wrong" }, { sub: "" }, { sub: "a".repeat(256) },
    ]) {
      await rejected(verify(sign(overrides), rawNonce));
    }
  });

  it("kiểm giới hạn giờ, email và nonce Google khi được gửi", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const time = Math.floor(Date.now() / 1000);
    const { googleToken } = fixtures;
    const { verifyGoogleIdToken } = verifier();
    await rejected(verifyGoogleIdToken(googleToken({ iat: undefined })));
    await rejected(verifyGoogleIdToken(googleToken({ exp: time - 1 })));
    await rejected(verifyGoogleIdToken(googleToken({ email_verified: "true" })));
    await rejected(verifyGoogleIdToken(googleToken({ email: undefined })));
    const profile = await verifyGoogleIdToken(googleToken({ nonce: undefined, iat: time + 60 }));
    expect(profile.provider).toBe("google");
    expect((await verifyGoogleIdToken(googleToken({ iat: time - 100, exp: time - 59 }))).provider).toBe("google");
    await rejected(verifier(fixtures.fetchKeys, {}).verifyGoogleIdToken(googleToken()));
  });

  it("bắt buộc nonce nguyên bản của Apple, chỉ chấp nhận băm SHA-256 khớp", async () => {
    const { appleToken, rawNonce } = fixtures;
    const { verifyAppleIdToken } = verifier();
    await rejected(verifyAppleIdToken(appleToken()));
    await rejected(verifyAppleIdToken(appleToken({ nonce: rawNonce }), rawNonce));
    await rejected(verifyAppleIdToken(appleToken({ nonce: undefined }), ""));
    await rejected(verifyAppleIdToken(appleToken({ exp: Math.floor(Date.now() / 1000) - 1 }), rawNonce));
    const profile = await verifyAppleIdToken(appleToken({ email_verified: true }), rawNonce);
    expect(profile.emailVerified).toBe(true);
  });

  it.each(["google", "apple"])("gộp tải đồng thời, tải lại kid lạ tối đa một lần/phút cho %s", async (provider) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const keys = [fixtures[provider].jwk];
    const fetchImpl = vi.fn(async () => Response.json({ keys }));
    const id = verifier(fetchImpl);
    const verify = provider === "google" ? id.verifyGoogleIdToken : id.verifyAppleIdToken;
    const token = (kid) => fixtures[provider].sign(fixtures.claims(provider), kid);
    const check = (value) => verify(value, fixtures.rawNonce);
    await Promise.all([check(token()), check(token())]);
    expect(fetchImpl.mock.calls.length).toBe(1);
    const next = signingKeys();
    keys.push(next.jwk);
    await Promise.all([
      check(next.sign(fixtures.claims(provider))),
      rejected(check(token(randomUUID()))),
    ]);
    await rejected(check(token(randomUUID())));
    expect(fetchImpl.mock.calls.length).toBe(2);
    vi.setSystemTime(Date.now() + 60000);
    await rejected(check(token(randomUUID())));
    expect(fetchImpl.mock.calls.length).toBe(3);
  });

  it.each([[90, 90], [864000, 86400]])("hết hạn cache theo max-age %i, trần 24 giờ", async (age, ttl) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetchImpl = vi.fn(async () => Response.json({ keys: [fixtures.google.jwk] }, {
      headers: { "cache-control": "public, max-age=" + age + ", must-revalidate" },
    }));
    const id = verifier(fetchImpl);
    const check = () => id.verifyGoogleIdToken(fixtures.googleToken());
    await check();
    vi.setSystemTime(Date.now() + ttl * 1000 - 1);
    await check();
    expect(fetchImpl.mock.calls.length).toBe(1);
    vi.setSystemTime(Date.now() + 1);
    await check();
    expect(fetchImpl.mock.calls.length).toBe(2);
  });

  it("không dùng khóa hết hạn khi tải lỗi, chặn kết quả quá lớn, sai loại và dữ liệu hỏng", async () => {
    const check = (fetchImpl) => verifier(fetchImpl).verifyGoogleIdToken(fixtures.googleToken());
    for (const response of [
      new Response("invalid"), new Response(null, { status: 503 }),
      Response.json({ keys: [fixtures.google.jwk] }, { headers: { "content-length": "999999" } }),
      Response.json({ keys: [fixtures.google.jwk], junk: "x".repeat(300000) }),
      Response.json({ keys: [{ ...fixtures.google.jwk, use: "enc" }] }),
      Response.json({ keys: [{ ...fixtures.google.jwk, alg: "RS512" }] }),
      Response.json({ keys: [{ ...fixtures.google.jwk, kty: "EC" }] }),
    ]) await rejected(check(async () => response));
    const fetchImpl = vi.fn().mockResolvedValueOnce(Response.json({ keys: [fixtures.google.jwk] }, {
      headers: { "cache-control": "max-age=0" },
    })).mockRejectedValue(new Error("Provider unavailable"));
    const id = verifier(fetchImpl);
    await id.verifyGoogleIdToken(fixtures.googleToken());
    await rejected(id.verifyGoogleIdToken(fixtures.googleToken()));
  });
});
