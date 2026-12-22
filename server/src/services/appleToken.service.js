import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

import { readProviderConfig } from "../config/providerAuth.js";
import AuthIdentity from "../models/AuthIdentity.js";
import { incrementMetric } from "../observability/metrics.js";
import { providerJson, providerRequest } from "./providerHttp.js";

const APPLE = "https://appleid.apple.com";
const appleCredentials = (apple) => {
  const secret = jwt.sign({}, apple.privateKey, {
    algorithm: "ES256", keyid: apple.keyId, issuer: apple.teamId,
    audience: APPLE, subject: apple.bundleId, expiresIn: 300,
  });
  return { client_id: apple.bundleId, client_secret: secret };
};

const activeIdentity = (identity) => ({
  _id: identity._id, userId: identity.userId, provider: "apple",
  status: "active", subject: identity.subject,
});

// Gắn bản mã với đúng liên kết và chủ sở hữu, kể cả khi bản mã bị sao chép.
const associatedData = (identity) =>
  Buffer.from(["htcoaching.apple.v1", identity._id, identity.userId, identity.subject].join("\0"));

const encrypt = (token, key, identity) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(associatedData(identity));
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64"),
  };
};

const decrypt = ({ iv, tag, data }, key, identity) => {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"), { authTagLength: 16 });
  decipher.setAAD(associatedData(identity));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
};

export const exchangeAppleToken = async (identity, authorizationCode, {
  env, config = readProviderConfig(env), fetchImpl = globalThis.fetch, verifyAppleIdToken, rawNonce,
} = {}) => {
  if (!authorizationCode) return;
  try {
    const { apple } = config;
    const body = new URLSearchParams({
      ...appleCredentials(apple), grant_type: "authorization_code", code: authorizationCode,
    });
    const response = await providerRequest(fetchImpl, APPLE + "/auth/token", body);
    const result = await providerJson(response);
    const token = result.refresh_token;
    if (typeof token !== "string" || !token.trim() || token.length > 16384) {
      throw new Error("Invalid Apple response");
    }
    if (result.id_token !== undefined) {
      const profile = await verifyAppleIdToken(result.id_token, rawNonce);
      if (profile.subject !== identity.subject) throw new Error("Apple identity mismatch");
    }
    const saved = await AuthIdentity.updateOne(activeIdentity(identity), {
      $set: { appleRefreshToken: encrypt(token, apple.encryptionKey, identity) },
    }, { runValidators: true });
    if (!saved.matchedCount) throw new Error("Apple identity unavailable");
  } catch {
    // Đăng nhập đã được xác minh độc lập. Không chuyển lỗi chứa dữ liệu Apple sang log.
    incrementMetric("auth.apple_token_exchange_failed");
  }
};

export const revokeAppleToken = async (identity, {
  env, config = readProviderConfig(env), fetchImpl = globalThis.fetch,
} = {}) => {
  try {
    if (identity.provider !== "apple") return false;
    const stored = identity.appleRefreshToken ? identity :
      await AuthIdentity.findOne(activeIdentity(identity)).select("+appleRefreshToken").lean();
    if (!stored?.appleRefreshToken) return false;
    const { apple } = config;
    const body = new URLSearchParams({
      ...appleCredentials(apple), token_type_hint: "refresh_token",
      token: decrypt(stored.appleRefreshToken, apple.encryptionKey, stored),
    });
    const response = await providerRequest(fetchImpl, APPLE + "/auth/revoke", body);
    await response.body?.cancel?.();
    return true;
  } catch {
    throw new Error("Apple revocation failed");
  }
};
