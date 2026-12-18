import { expect, it } from "vitest";
import {
  appleLinkResponse, authResponse, errorEnvelope, logoutResponse, meResponse,
  revokeOthersResponse, revokeSessionResponse, sessionsResponse, successEnvelope, role,
} from "../src/index.js";

const id = "12ab".repeat(6);
const timestamp = "2026-12-18T02:10:30.000Z";
const user = { id, name: "An", role: "user", avatar: "" };
const tokens = {
  user,
  accessToken: "a",
  accessTokenExpiresAt: timestamp,
  refreshToken: "r",
  refreshTokenExpiresAt: timestamp,
};
const session = {
  id, clientType: "web", deviceLabel: null, current: true, lastUsedAt: timestamp, createdAt: timestamp,
};
const ok = (data: unknown) => ({ success: true, data });

it("hai envelope tách biệt, lỗi phải có mã và câu thông báo", () => {
  const error = { success: false, code: "FAILED", message: "Thử lại" };
  expect(errorEnvelope.parse(error)).toEqual(error);
  expect(successEnvelope(role).parse(ok("user"))).toEqual(ok("user"));
  for (const value of [ok(1), { ...error, code: "" }, { ...error, message: 1 }, { ...error, stack: "" }, {}]) {
    expect(errorEnvelope.safeParse(value).success).toBe(false);
  }
  expect(successEnvelope(role).safeParse(error).success).toBe(false);
});

for (const [name, schema, data, bad] of [
  ["auth", authResponse, tokens, { ...tokens, accessTokenExpiresAt: "mai" }],
  ["me", meResponse, { ...user, email: null }, { ...user, email: 2 }],
  ["sessions", sessionsResponse, { sessions: [session] }, { sessions: [{ ...session, current: 1 }] }],
  ["link", appleLinkResponse, { linked: true }, { linked: false }],
  ["logout", logoutResponse, { loggedOut: true }, { loggedOut: "true" }],
  ["revoke", revokeSessionResponse, { revoked: true }, { revoked: 1 }],
  ["revokeOthers", revokeOthersResponse, { revokedCount: 0 }, { revokedCount: -1 }],
] as const) {
  it(name + " chỉ trả DTO công khai đầy đủ", () => {
    expect(schema.parse(ok(data))).toEqual(ok(data));
    for (const key of Object.keys(data)) {
      const partial: Record<string, unknown> = { ...data };
      delete partial[key];
      expect(schema.safeParse(ok(partial)).success).toBe(false);
    }
    for (const value of [ok(bad), ok({ ...data, jti: "x" }), { ...ok(data), debug: 1 }, { success: false, data }]) {
      expect(schema.safeParse(value).success).toBe(false);
    }
  });
}

it("từ chối dữ liệu nội bộ và phiên thiếu trường, chấp nhận thông tin công khai", () => {
  for (const key of ["sub", "familyId", "jti", "tokenDigest", "appleRefreshToken"]) {
    expect(authResponse.safeParse(ok({ ...tokens, user: { ...user, [key]: "x" } })).success).toBe(false);
    expect(sessionsResponse.safeParse(ok({ sessions: [{ ...session, [key]: "x" }] })).success).toBe(false);
  }
  for (const key of Object.keys(session)) {
    const partial: Record<string, unknown> = { ...session };
    delete partial[key];
    expect(sessionsResponse.safeParse(ok({ sessions: [partial] })).success).toBe(false);
  }
  expect(meResponse.safeParse(ok({ ...user, email: "a@example.invalid" })).success).toBe(true);
  for (const clientType of ["android", "ios", "web"]) {
    const device = { ...session, clientType, deviceLabel: "Điện thoại" };
    expect(sessionsResponse.safeParse(ok({ sessions: [device] })).success).toBe(true);
  }
});
