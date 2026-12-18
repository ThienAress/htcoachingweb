import { createPrivateKey } from "node:crypto";

const nativeClientId = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
const appleId = /^[A-Z0-9]{10}$/;
const bundleId = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

const parsePrivateKey = (value) => {
  if (typeof value !== "string" || !value || value.length > 8192) return null;
  try {
    const key = createPrivateKey(value.replace(/\\n/g, "\n"));
    return key.asymmetricKeyType === "ec" && key.asymmetricKeyDetails?.namedCurve === "prime256v1"
      ? key : null;
  } catch {
    return null;
  }
};

const parseEncryptionKey = (value) => {
  if (typeof value !== "string" || value.length !== 44) return null;
  const bytes = Buffer.from(value, "base64");
  return bytes.length === 32 && bytes.toString("base64") === value ? bytes : null;
};

const readApple = (env, invalid) => {
  if (env.APPLE_SIGN_IN_ENABLED !== "true") return null;
  const privateKey = parsePrivateKey(env.APPLE_PRIVATE_KEY);
  const encryptionKey = parseEncryptionKey(env.APPLE_TOKEN_ENCRYPTION_KEY);
  const valid = {
    APPLE_BUNDLE_ID: env.APPLE_BUNDLE_ID?.length <= 255 && bundleId.test(env.APPLE_BUNDLE_ID),
    APPLE_TEAM_ID: appleId.test(env.APPLE_TEAM_ID),
    APPLE_KEY_ID: appleId.test(env.APPLE_KEY_ID),
    APPLE_PRIVATE_KEY: Boolean(privateKey),
    APPLE_TOKEN_ENCRYPTION_KEY: Boolean(encryptionKey),
  };
  const errors = Object.keys(valid).filter((name) => !valid[name]);
  if (errors.length) {
    invalid.push(...errors);
    return null;
  }
  return {
    bundleId: env.APPLE_BUNDLE_ID, teamId: env.APPLE_TEAM_ID, keyId: env.APPLE_KEY_ID,
    privateKey, encryptionKey,
  };
};

export const readProviderConfig = (env = process.env) => {
  const invalid = [];
  const googleClientIds = [];
  if (env.GOOGLE_CLIENT_ID) googleClientIds.push(env.GOOGLE_CLIENT_ID);
  for (const name of ["GOOGLE_IOS_CLIENT_ID", "GOOGLE_ANDROID_CLIENT_ID"]) {
    const value = env[name];
    if (!value) continue;
    if (value.length <= 255 && nativeClientId.test(value)) googleClientIds.push(value);
    else invalid.push(name);
  }
  const apple = readApple(env, invalid);
  return { googleClientIds, apple, invalid };
};
