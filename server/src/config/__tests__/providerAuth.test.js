import { generateKeyPairSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createProviderEnv } from "../../__tests__/providerAuthFixtures.js";
import { validateProductionEnvironment } from "../productionReadiness.js";

const providerErrors = (env) => validateProductionEnvironment(env, { strict: true }).errors
  .map(({ code }) => code).filter((code) => /^(APPLE_|GOOGLE_(IOS|ANDROID)_)/.test(code));

describe("biến môi trường xác thực ứng dụng", () => {
  it("chỉ kiểm hai client ID tùy chọn khi khai báo", () => {
    expect(providerErrors({})).toEqual([]);
    expect(providerErrors(createProviderEnv())).toEqual([]);
    expect(providerErrors({
      GOOGLE_IOS_CLIENT_ID: "invalid",
      GOOGLE_ANDROID_CLIENT_ID: "1234-android.apps.googleusercontent.com.invalid",
    }).sort()).toEqual(["GOOGLE_ANDROID_CLIENT_ID_INVALID", "GOOGLE_IOS_CLIENT_ID_INVALID"]);
  });

  it.each([undefined, "false", "TRUE", "1"])("Apple tắt khi cờ là %s", (flag) => {
    expect(providerErrors({ APPLE_SIGN_IN_ENABLED: flag, APPLE_TEAM_ID: "wrong" })).toEqual([]);
  });

  it("đòi đủ năm biến khi bật Apple", () => {
    expect(providerErrors({ APPLE_SIGN_IN_ENABLED: "true" }).sort()).toEqual([
      "APPLE_BUNDLE_ID_MISSING", "APPLE_KEY_ID_MISSING", "APPLE_PRIVATE_KEY_MISSING",
      "APPLE_TEAM_ID_MISSING", "APPLE_TOKEN_ENCRYPTION_KEY_MISSING",
    ]);
  });

  it("kiểm tra đúng định dạng và không ghi giá trị vào kết quả", () => {
    const env = {
      APPLE_SIGN_IN_ENABLED: "true", APPLE_BUNDLE_ID: "com..app", APPLE_TEAM_ID: "malformed",
      APPLE_KEY_ID: "too-long-apple-id", APPLE_PRIVATE_KEY: randomBytes(32).toString("hex"),
      APPLE_TOKEN_ENCRYPTION_KEY: randomBytes(31).toString("base64"),
    };
    expect(providerErrors(env).sort()).toEqual([
      "APPLE_BUNDLE_ID_INVALID", "APPLE_KEY_ID_INVALID", "APPLE_PRIVATE_KEY_INVALID",
      "APPLE_TEAM_ID_INVALID", "APPLE_TOKEN_ENCRYPTION_KEY_INVALID",
    ]);
    const output = JSON.stringify(validateProductionEnvironment(env));
    expect(output.includes(env.APPLE_PRIVATE_KEY) || output.includes(env.APPLE_TOKEN_ENCRYPTION_KEY)).toBe(false);
  });

  it("nhận PEM xuống dòng dạng escape, chặn sai đường cong và base64 có ký tự thừa", () => {
    const env = createProviderEnv();
    env.APPLE_PRIVATE_KEY = env.APPLE_PRIVATE_KEY.replace(/\n/g, "\\n");
    expect(providerErrors(env)).toEqual([]);
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "secp384r1" });
    env.APPLE_PRIVATE_KEY = privateKey.export({ format: "pem", type: "pkcs8" });
    env.APPLE_TOKEN_ENCRYPTION_KEY += "!";
    expect(providerErrors(env).sort()).toEqual(["APPLE_PRIVATE_KEY_INVALID", "APPLE_TOKEN_ENCRYPTION_KEY_INVALID"]);
  });
});
