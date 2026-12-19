import { createHash, createPublicKey, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";

import { readProviderConfig } from "../config/providerAuth.js";
import { providerJson, providerRequest } from "./providerHttp.js";

const GOOGLE_KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const APPLE_KEYS = "https://appleid.apple.com/auth/keys";
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
const APPLE_ISSUER = "https://appleid.apple.com";
const MAX_CLOCK_SKEW = 60;
const KEY_ID = /^[A-Za-z0-9_-]{1,128}$/;
const invalid = () => Object.assign(new Error("Không thể xác minh tài khoản. Vui lòng đăng nhập lại."), {
  status: 401, code: "IDENTITY_INVALID", expose: true,
});

const cacheDuration = (headers) => {
  const control = headers?.get?.("cache-control") ?? "";
  if (/\b(?:no-store|no-cache)\b/i.test(control)) return 0;
  const seconds = /(?:^|,)\s*max-age\s*=\s*"?(\d+)"?\s*(?:,|$)/i.exec(control)?.[1];
  return Math.min(Number(seconds ?? 3600), 86400) * 1000;
};

const loadKeys = async (fetchImpl, endpoint) => {
  const response = await providerRequest(fetchImpl, endpoint);
  const jwks = await providerJson(response);
  if (!Array.isArray(jwks?.keys) || jwks.keys.length > 64) throw invalid();
  const keys = new Map();
  for (const key of jwks.keys) {
    if (key?.kty !== "RSA" || typeof key.kid !== "string" || !KEY_ID.test(key.kid) ||
        (key.use && key.use !== "sig") || (key.alg && key.alg !== "RS256")) continue;
    if (keys.has(key.kid)) throw invalid();
    const publicKey = createPublicKey({ key, format: "jwk" });
    if (publicKey.asymmetricKeyDetails.modulusLength >= 2048) keys.set(key.kid, publicKey);
  }
  if (!keys.size) throw invalid();
  return { keys, expiresAt: Date.now() + cacheDuration(response.headers) };
};

// Mỗi nhà cung cấp có cache và lần tải đang chạy riêng. Một kid chưa biết
// chỉ được ép tải lại trước hạn một lần/phút, kể cả khi lần tải đó thất bại.
const keyResolver = (fetchImpl, endpoint) => {
  let cache;
  let pending;
  let nextReload = 0;
  let retryAt = 0;
  return async (kid) => {
    const now = Date.now();
    const fresh = cache && now < cache.expiresAt;
    if (fresh && cache.keys.has(kid)) return cache.keys.get(kid);
    if (!pending) {
      if (now < retryAt || (fresh && now < nextReload)) throw invalid();
      if (fresh) nextReload = now + 60000;
      pending = loadKeys(fetchImpl, endpoint)
        .then((value) => { cache = value; })
        .catch(() => {
          retryAt = Date.now() + 60000;
          throw invalid();
        })
        .finally(() => { pending = null; });
    }
    await pending;
    if (!cache.keys.has(kid)) throw invalid();
    return cache.keys.get(kid);
  };
};

const claimsFor = async (token, keyFor, issuer, audience, clockTolerance) => {
  if (typeof token !== "string" || token.length > 16384 || !audience.length) throw invalid();
  const header = jwt.decode(token, { complete: true })?.header;
  if (header?.alg !== "RS256" || typeof header.kid !== "string" || !KEY_ID.test(header.kid)) throw invalid();
  const key = await keyFor(header.kid);
  const claims = jwt.verify(token, key, { algorithms: ["RS256"], issuer, audience, clockTolerance });
  const { aud, exp, iat, sub } = claims;
  if (typeof aud !== "string" || !Number.isSafeInteger(exp) || typeof sub !== "string" ||
      !sub || sub.length > 255 || /\s/u.test(sub)) throw invalid();
  if (iat !== undefined && (!Number.isSafeInteger(iat) || iat < 0 ||
      iat > Math.floor(Date.now() / 1000) + MAX_CLOCK_SKEW || iat >= exp)) throw invalid();
  return claims;
};

const validEmail = (value) => typeof value === "string" && value.length <= 320 &&
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(value);

const matchesNonce = (value, expected) => {
  if (typeof value !== "string" || typeof expected !== "string") return false;
  const actual = Buffer.from(value);
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
};

const checkFreshness = ({ iat, exp }, after) => {
  if (after === undefined) return;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(iat) || iat <= after || iat > now + MAX_CLOCK_SKEW || now - iat > 120 || exp <= now) {
    throw invalid();
  }
};

export const createProviderIdVerifier = ({ env, config = readProviderConfig(env), fetchImpl = globalThis.fetch } = {}) => {
  const googleKey = keyResolver(fetchImpl, GOOGLE_KEYS);
  const appleKey = keyResolver(fetchImpl, APPLE_KEYS);

  const verifyGoogleIdToken = async (token, nonce, after) => {
    try {
      const claims = await claimsFor(token, googleKey, GOOGLE_ISSUERS, config.googleClientIds, MAX_CLOCK_SKEW);
      checkFreshness(claims, after);
      if (claims.iat === undefined || claims.email_verified !== true || !validEmail(claims.email) ||
          (nonce !== undefined && !matchesNonce(claims.nonce, nonce))) throw invalid();
      return {
        provider: "google", subject: claims.sub, email: claims.email, emailVerified: true,
        hostedDomain: claims.hd, name: claims.name, avatar: claims.picture,
      };
    } catch {
      throw invalid();
    }
  };

  const verifyAppleIdToken = async (token, rawNonce, after) => {
    try {
      if (!config.apple || typeof rawNonce !== "string" || !rawNonce) throw invalid();
      const claims = await claimsFor(token, appleKey, APPLE_ISSUER, [config.apple.bundleId], 0);
      checkFreshness(claims, after);
      if (!matchesNonce(claims.nonce, createHash("sha256").update(rawNonce).digest("hex"))) throw invalid();
      const verified = claims.email_verified === true || claims.email_verified === "true";
      if (claims.email !== undefined && (!verified || !validEmail(claims.email))) throw invalid();
      return {
        provider: "apple", subject: claims.sub, email: claims.email, emailVerified: verified,
      };
    } catch {
      throw invalid();
    }
  };

  const verifyReauthentication = async ({ provider, idToken, nonce, identityToken, rawNonce }, sessionId, after) => {
    if (!sessionId || !Number.isSafeInteger(after)) throw invalid();
    // Chỉ phiên Bearer đã xác minh quyết định nonce dùng để kiểm tra chữ ký và claim.
    const expected = createHash("sha256").update("reauth:" + sessionId).digest("base64url");
    if (provider === "apple") {
      if (!matchesNonce(rawNonce, expected)) throw invalid();
      return verifyAppleIdToken(identityToken, expected, after);
    }
    if (provider !== "google" || !matchesNonce(nonce, expected)) throw invalid();
    return verifyGoogleIdToken(idToken, expected, after);
  };

  return { verifyGoogleIdToken, verifyAppleIdToken, verifyReauthentication };
};
