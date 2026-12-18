import { createHash, generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

export const createProviderEnv = () => {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  return {
    GOOGLE_CLIENT_ID: "1234567890-web.apps.googleusercontent.com",
    GOOGLE_IOS_CLIENT_ID: "1234567890-ios.apps.googleusercontent.com",
    GOOGLE_ANDROID_CLIENT_ID: "1234567890-android.apps.googleusercontent.com",
    APPLE_SIGN_IN_ENABLED: "true",
    APPLE_BUNDLE_ID: "com.example.training",
    APPLE_TEAM_ID: "A1B2C3D4E5",
    APPLE_KEY_ID: "K9L8M7N6O5",
    APPLE_PRIVATE_KEY: privateKey.export({ format: "pem", type: "pkcs8" }),
    APPLE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  };
};

export const signingKeys = (kid = randomUUID()) => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" };
  const sign = (claims, keyid = kid) => jwt.sign(claims, privateKey, {
    algorithm: "RS256", keyid, noTimestamp: claims.iat === undefined,
  });
  return { jwk, sign };
};

export const createProviders = () => {
  const env = createProviderEnv();
  const rawNonce = randomUUID();
  // Cố ý dùng cùng mã khóa để phát hiện trường hợp trộn cache giữa hai nhà cung cấp.
  const google = signingKeys();
  const apple = signingKeys(google.jwk.kid);
  const profiles = {
    google: {
      iss: "https://accounts.google.com", aud: env.GOOGLE_IOS_CLIENT_ID,
      sub: randomUUID(), email: randomUUID() + "@gmail.com", email_verified: true,
      nonce: rawNonce, name: "Học viên", picture: "https://example.invalid/avatar",
    },
    apple: {
      iss: "https://appleid.apple.com", aud: env.APPLE_BUNDLE_ID,
      sub: randomUUID(), email: randomUUID() + "@privaterelay.appleid.com", email_verified: "true",
      nonce: createHash("sha256").update(rawNonce).digest("hex"),
    },
  };
  const claims = (provider, overrides = {}) => {
    const iat = Math.floor(Date.now() / 1000);
    const payload = { ...profiles[provider], iat, exp: iat + 600, ...overrides };
    for (const key of Object.keys(payload)) {
      if (payload[key] === undefined) delete payload[key];
    }
    return payload;
  };
  const googleToken = (overrides, keyid) => google.sign(claims("google", overrides), keyid);
  const appleToken = (overrides, keyid) => apple.sign(claims("apple", overrides), keyid);
  const fetchKeys = async (url) => {
    if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [google.jwk] });
    if (url === "https://appleid.apple.com/auth/keys") return Response.json({ keys: [apple.jwk] });
    throw new Error("Unexpected provider endpoint");
  };
  return { env, rawNonce, google, apple, claims, googleToken, appleToken, fetchKeys };
};
