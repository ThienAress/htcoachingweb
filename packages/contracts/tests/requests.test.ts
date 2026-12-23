import { describe, expect, it } from "vitest";
import {
  appleLinkRequest, appleLoginRequest, browserLoginRequest, clientType, emptyInput, googleLoginRequest,
  refreshReason, refreshRequest, role, roleLabels, sessionParams,
} from "../src/index.js";

const idToken = crypto.randomUUID();
const refreshToken = crypto.randomUUID();
const appleRequired = { identityToken: crypto.randomUUID(), rawNonce: crypto.randomUUID() };
const appleLimits = {
  identityToken: 16384, rawNonce: 512, authorizationCode: 4096, fullName: 150, deviceLabel: 80,
};
const cases = [
  {
    name: "Google", schema: googleLoginRequest, required: { idToken, clientType: "android" },
    limits: { idToken: 16384, nonce: 512, deviceLabel: 80 },
  },
  {
    name: "Apple", schema: appleLoginRequest, required: { ...appleRequired, clientType: "ios" },
    limits: appleLimits,
  },
  {
    name: "Liên kết Apple", schema: appleLinkRequest, required: appleRequired, limits: appleLimits,
  },
  {
    name: "Làm mới", schema: refreshRequest, required: { refreshToken },
    limits: { refreshToken: 4096 },
  },
];

for (const { name, schema, required, limits } of cases) {
  describe(name, () => {
    it("giữ đúng trường bắt buộc, từ chối trường lạ hoặc sai kiểu", () => {
      expect(schema.parse(required)).toEqual(required);
      for (const key of Object.keys(required)) {
        const partial: Record<string, unknown> = { ...required };
        delete partial[key];
        expect(schema.safeParse(partial).success).toBe(false);
      }
      for (const data of [null, [], 42, { ...required, extra: true }, { ...required, ["__proto__"]: "x" }]) {
        expect(schema.safeParse(data).success).toBe(false);
      }
    });

    it.each(Object.entries(limits))("%s dài 1..%i ký tự Unicode như JSON Schema", (key, max) => {
      for (const value of [" ", "a".repeat(max), "📱".repeat(max)]) {
        expect(schema.safeParse({ ...required, [key]: value }).success).toBe(true);
      }
      for (const value of ["", "a".repeat(max + 1), "📱".repeat(max + 1), null, 1, {}, []]) {
        expect(schema.safeParse({ ...required, [key]: value }).success).toBe(false);
      }
    });
  });
}

it("chỉ nhận hệ điều hành app, Apple chỉ iOS (tuỳ chọn khi liên kết)", () => {
  expect(clientType.options).toEqual(["ios", "android"]);
  for (const platform of ["android", "ios", "web", "IOS", 1, null]) {
    const apple = { ...appleRequired, clientType: platform };
    expect(appleLoginRequest.safeParse(apple).success).toBe(platform === "ios");
    expect(appleLinkRequest.safeParse(apple).success).toBe(platform === "ios");
    expect(googleLoginRequest.safeParse({ idToken, clientType: platform }).success)
      .toBe(platform === "ios" || platform === "android");
  }
});

it("đăng nhập qua trình duyệt chỉ nhận mã và chuỗi đối chiếu đúng dạng", () => {
  const login = { code: "a".repeat(43), codeVerifier: "b".repeat(64), clientType: "ios" };
  expect(browserLoginRequest.parse(login)).toEqual(login);
  for (const wrong of [
    { code: "a".repeat(42) }, { code: "a".repeat(44) }, { code: "a".repeat(42) + "=" }, { code: ["a"] },
    { codeVerifier: "b".repeat(42) }, { codeVerifier: "b".repeat(129) }, { clientType: "web" }, { userId: "1" },
  ]) expect(browserLoginRequest.safeParse({ ...login, ...wrong }).success).toBe(false);
});

it("giới hạn lý do làm mới và vai trò", () => {
  expect(refreshReason.options).toEqual(["foreground", "background"]);
  for (const reason of [...refreshReason.options, "cron", null, 1]) {
    expect(refreshRequest.safeParse({ refreshToken, reason }).success)
      .toBe(reason === "foreground" || reason === "background");
  }
  expect(role.options).toEqual(["user", "trainer", "admin"]);
  expect(role.safeParse("coach").success).toBe(false);
  expect(role.options.map((key) => roleLabels[key])).toEqual(["Khách hàng", "Huấn luyện viên", "Quản trị viên"]);
});

it("params chỉ có mã phiên 24 ký tự hex, các route còn lại chỉ nhận object rỗng", () => {
  const id = "aF08".repeat(6);
  expect(sessionParams.parse({ id })).toEqual({ id });
  for (const data of [{}, { id, extra: 0 }, { id: 1 }, { id: id.slice(1) }, { id: id + "1" }, { id: "z".repeat(24) }]) {
    expect(sessionParams.safeParse(data).success).toBe(false);
  }
  expect(emptyInput.parse({})).toEqual({});
  for (const data of [null, [], "x", { id }]) expect(emptyInput.safeParse(data).success).toBe(false);
});
