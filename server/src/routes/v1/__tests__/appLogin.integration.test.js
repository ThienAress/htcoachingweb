import { randomUUID } from "node:crypto";
import { appleLinkResponse, authResponse, errorEnvelope, logoutResponse } from "@htcoaching/contracts";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createProviders } from "../../../__tests__/providerAuthFixtures.js";
import { clearCollections, setupTestDB, teardownTestDB, withRefreshCsrf } from "../../../__tests__/setup.js";
import { requestTelemetry } from "../../../middlewares/requestTelemetry.js";
import { rejectUnsafeMongoInput } from "../../../middlewares/requestSanitization.js";
import AuthIdentity from "../../../models/AuthIdentity.js";
import AuthSession from "../../../models/AuthSession.js";
import User from "../../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../../observability/metrics.js";
import { createAuthSession } from "../../../services/authSession.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import authRoutes from "../../auth.routes.js";
import { createV1Router, v1ErrorHandler, v1NotFound } from "../index.js";

let providers;
let app;
let fetchImpl;
let appleRefresh;
const createApp = (env) => {
  const server = express();
  server.use(requestTelemetry);
  server.use(express.json({ limit: "32kb" }));
  server.use(rejectUnsafeMongoInput);
  server.use(cookieParser());
  server.use("/api/v1", createV1Router({ env, fetchImpl }), v1NotFound, v1ErrorHandler);
  server.use("/api/auth", authRoutes);
  return server;
};
const post = (suffix, input = {}) => request(app).post("/api/v1/auth/" + suffix).send(input);
const withBearer = (call, accessToken) => call.set("Authorization", "Bearer " + accessToken);
const getMe = (accessToken) => withBearer(request(app).get("/api/v1/me"), accessToken);
const googleBody = (overrides) => ({
  idToken: providers.googleToken(overrides), clientType: "android", nonce: providers.rawNonce,
  deviceLabel: "Pixel · 8 (<Android>)",
});
const appleBody = (overrides) => ({
  identityToken: providers.appleToken(overrides), rawNonce: providers.rawNonce, clientType: "ios",
});
const noEmail = { email: undefined, email_verified: undefined };

const checkDto = (response) => {
  expect(authResponse.safeParse(response.body).success).toBe(true);
  expect(response.status).toBe(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(Boolean(response.headers["set-cookie"])).toBe(false);
  expect(Object.keys(response.body).sort()).toEqual(["data", "success"]);
  expect(response.body.success).toBe(true);
  const { data } = response.body;
  expect(Object.keys(data).sort()).toEqual([
    "accessToken", "accessTokenExpiresAt", "refreshToken", "refreshTokenExpiresAt", "user",
  ]);
  expect(Object.keys(data.user).sort()).toEqual(["avatar", "id", "name", "role"]);
  expect(Number.isFinite(Date.parse(data.accessTokenExpiresAt))).toBe(true);
  expect(Number.isFinite(Date.parse(data.refreshTokenExpiresAt))).toBe(true);
  expect(jwt.decode(data.accessToken).aud).toBe("htcoaching-app");
  return data;
};
const checkError = (response, status, code) => {
  expect(errorEnvelope.safeParse(response.body).success).toBe(true);
  expect(response.status).toBe(status);
  expect(Boolean(response.headers["set-cookie"])).toBe(false);
  expect(Object.keys(response.body).sort()).toEqual(["code", "message", "success"]);
  expect(response.body.success).toBe(false);
  expect(response.body.code).toBe(code);
  expect(response.body.message).toMatch(/[^\x00-\x7F]/);
};

beforeAll(async () => {
  providers = createProviders();
  await setupTestDB();
  await Promise.all([AuthIdentity.init(), AuthSession.init(), User.init()]);
});
beforeEach(() => {
  for (const level of ["info", "security", "error"]) vi.spyOn(safeLog, level).mockImplementation(() => {});
  appleRefresh = randomUUID();
  fetchImpl = vi.fn(async (url) => {
    if (url === "https://appleid.apple.com/auth/token") return Response.json({ refresh_token: appleRefresh });
    return providers.fetchKeys(url);
  });
  app = createApp(providers.env);
});
afterEach(async () => {
  vi.restoreAllMocks();
  resetMetricsForTests();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("đăng nhập và phiên v1 qua HTTP", () => {
  it("giữ hợp đồng lỗi v1 cho yêu cầu bị từ chối trước controller", async () => {
    const detail = randomUUID();
    const path = "/api/v1/auth/google";
    const malformed = await request(app).post(path).type("json").send('{"idToken":"' + detail);
    checkError(malformed, 400, "BAD_REQUEST");
    const oversized = randomUUID().repeat(1000);
    checkError(await post("google", { idToken: oversized }), 413, "PAYLOAD_TOO_LARGE");
    const invalid = await post("google", { idToken: { $invalid: detail } });
    checkError(invalid, 400, "UNSAFE_REQUEST_KEY");
    const charset = await request(app).post(path).set("Content-Type", "application/json; charset=ascii").send("{}");
    checkError(charset, 415, "UNSUPPORTED_MEDIA_TYPE");
    const output = JSON.stringify([malformed.body, invalid.body, safeLog.info.mock.calls, safeLog.error.mock.calls]);
    expect(output.includes(detail)).toBe(false);
    expect(fetchImpl.mock.calls.length).toBe(0);
  });

  it("tạo phiên riêng từ Google, bỏ qua cookie, trả đúng DTO và nhãn an toàn", async () => {
    const body = googleBody({ role: "admin" });
    const response = await post("google", body).set("Cookie", ["accessToken=unused", "refreshToken=unused"]);
    const data = checkDto(response);
    expect(data.user.role).toBe("user");
    expect(data.user.name).toBe("Học viên");
    const saved = await AuthSession.findOne({ userId: data.user.id }).select("+tokenDigest").lean();
    expect(saved.deviceLabel).toBe("Pixel · 8 (Android)");
    expect(saved.clientType).toBe("android");
    expect(JSON.stringify(saved).includes(data.refreshToken)).toBe(false);
    const me = await getMe(data.accessToken);
    expect(me.status).toBe(200);
    expect(me.body.data.email === providers.claims("google").email).toBe(true);
    checkError(await getMe(body.idToken), 401, "SESSION_INVALID");
    checkError(await getMe(providers.appleToken()), 401, "SESSION_INVALID");
    const events = safeLog.info.mock.calls.map(([, fields]) => fields);
    expect(events).toContainEqual(expect.objectContaining({
      apiVersion: "v1", operation: "auth.google", authKind: "public", platform: "android",
    }));
    const logs = JSON.stringify([events, getMetricsSnapshot()]);
    for (const value of [body.idToken, body.nonce, me.body.data.email, data.accessToken, saved.familyId,
      data.user.id, saved._id, saved.tokenDigest, providers.claims("google").sub]) {
      expect(logs.includes(value)).toBe(false);
    }
  });

  it("đăng nhập theo email Google đã xác thực cho tài khoản chờ duyệt, từ chối khi đổi email", async () => {
    const email = providers.claims("google").email;
    const user = await User.create({ email, role: "trainer", name: "Huấn luyện viên" });
    const data = checkDto(await post("google", googleBody()));
    expect(data.user.id === user.id).toBe(true);
    expect(data.user.role).toBe("trainer");
    expect(await AuthIdentity.countDocuments({ userId: user.id, status: "pending" })).toBe(1);
    checkError(await post("google", googleBody({ email: randomUUID() + "@gmail.com" })), 409, "IDENTITY_ALREADY_LINKED");
    expect(await AuthSession.countDocuments()).toBe(1);
  });

  it("cách ly làm mới giữa web và ứng dụng, chỉ đọc body, phát hiện dùng lại và thu hồi cả phiên", async () => {
    const data = checkDto(await post("google", googleBody()));
    const web = await createAuthSession(await User.findById(data.user.id));
    const wrongWeb = await withRefreshCsrf(request(app).post("/api/auth/refresh"), ["refreshToken=" + data.refreshToken]);
    expect(wrongWeb.status).toBe(403);
    checkError(await post("refresh", { refreshToken: web.refreshToken }), 403, "REFRESH_INVALID");
    checkError(await post("refresh", { refreshToken: randomUUID() }), 401, "REFRESH_INVALID");
    const cookieOnly = await post("refresh").set("Cookie", "refreshToken=" + data.refreshToken);
    checkError(cookieOnly, 400, "VALIDATION_FAILED");
    const rotated = checkDto(await post("refresh", {
      refreshToken: data.refreshToken, reason: "background",
    }).set("Cookie", "refreshToken=" + web.refreshToken));
    expect(rotated.refreshToken !== data.refreshToken).toBe(true);
    expect((await getMe(rotated.accessToken)).status).toBe(200);
    checkError(await post("refresh", { refreshToken: data.refreshToken }), 401, "REFRESH_INVALID");
    checkError(await post("refresh", { refreshToken: rotated.refreshToken }), 401, "REFRESH_INVALID");
    checkError(await getMe(rotated.accessToken), 401, "SESSION_INVALID");
    expect((await AuthSession.findOne({ clientType: "android" })).revokeReason).toBe("reuse");
    expect((await AuthSession.findOne({ clientType: "web" })).revokedAt).toBeNull();
  });

  it("chỉ đăng xuất phiên hiện tại, từ chối cookie, trộn thông tin và phiên quá hạn", async () => {
    const first = checkDto(await post("google", googleBody()));
    const second = checkDto(await post("google", googleBody()));
    const web = await createAuthSession(await User.findById(first.user.id));
    for (const route of ["logout", "identities/apple"]) {
      const cookie = () => post(route).set("Cookie", "accessToken=" + web.accessToken);
      checkError(await cookie(), 401, "SESSION_INVALID");
      checkError(await withBearer(cookie(), first.accessToken), 400, "AUTH_MIXED_CREDENTIALS");
      checkError(await withBearer(post(route), web.accessToken), 401, "SESSION_INVALID");
    }
    const logout = await withBearer(post("logout"), first.accessToken);
    expect(logout.status).toBe(200);
    expect(logoutResponse.safeParse(logout.body).success).toBe(true);
    expect(logout.body).toEqual({ success: true, data: { loggedOut: true } });
    checkError(await getMe(first.accessToken), 401, "SESSION_INVALID");
    expect((await AuthSession.findById(jwt.decode(first.accessToken).sid)).revokeReason).toBe("logout");
    expect((await getMe(second.accessToken)).status).toBe(200);
    await AuthSession.updateOne({ _id: jwt.decode(second.accessToken).sid }, { idleExpiresAt: new Date(0) });
    checkError(await post("refresh", { refreshToken: second.refreshToken }), 401, "REFRESH_INVALID");
  });

  it("ghi liên kết Apple và email relay, nhận lần sau thiếu email, lỗi đổi mã không chặn đăng nhập", async () => {
    const authorizationCode = randomUUID();
    const input = { ...appleBody(), fullName: "Tên ban đầu", authorizationCode };
    const data = checkDto(await post("apple", input).set("Cookie", "accessToken=unused"));
    expect(data.user.name).toBe("Tên ban đầu");
    const identity = await AuthIdentity.findOne({ userId: data.user.id }).select("+appleRefreshToken").lean();
    expect(identity.emailAtLink === providers.claims("apple").email).toBe(true);
    expect(Boolean(identity.appleRefreshToken?.data)).toBe(true);
    expect(JSON.stringify(identity).includes(appleRefresh)).toBe(false);
    fetchImpl.mockRejectedValueOnce(new Error(authorizationCode));
    const next = checkDto(await post("apple", { ...appleBody(noEmail), fullName: "Tên khác", authorizationCode }));
    expect(next.user.id === data.user.id && next.user.name === data.user.name).toBe(true);
    expect(await User.countDocuments()).toBe(1);
    expect(getMetricsSnapshot().counters["auth.apple_token_exchange_failed"]).toBe(1);
    const logs = JSON.stringify([safeLog.info.mock.calls, safeLog.security.mock.calls, safeLog.error.mock.calls]);
    for (const value of [authorizationCode, input.identityToken, input.rawNonce, appleRefresh, identity.subject]) {
      expect(logs.includes(value)).toBe(false);
    }
  });

  it("đòi email lần đầu, từ chối gộp theo email Apple và chỉ cho chủ phiên liên kết", async () => {
    const google = checkDto(await post("google", googleBody()));
    checkError(await post("apple", appleBody(noEmail)), 422, "APPLE_EMAIL_REQUIRED");
    const email = providers.claims("google").email;
    checkError(await post("apple", appleBody({ email })), 409, "ACCOUNT_EXISTS_LINK_REQUIRED");
    expect(await AuthIdentity.countDocuments({ provider: "apple" })).toBe(0);
    expect(await User.countDocuments()).toBe(1);
    const link = (owner, input) => withBearer(post("identities/apple", input), owner.accessToken);
    const linked = await link(google, appleBody(noEmail));
    expect(linked.status).toBe(200);
    expect(appleLinkResponse.safeParse(linked.body).success).toBe(true);
    expect(linked.body).toEqual({ success: true, data: { linked: true } });
    expect((await link(google, appleBody(noEmail))).status).toBe(200);
    const other = checkDto(await post("google", googleBody({ sub: randomUUID(), email: randomUUID() + "@gmail.com" })));
    checkError(await link(other, appleBody()), 409, "IDENTITY_ALREADY_LINKED");
    checkError(await link(google, appleBody({ sub: randomUUID() })), 409, "IDENTITY_ALREADY_LINKED");
    const login = checkDto(await post("apple", appleBody(noEmail)));
    expect(login.user.id === google.user.id).toBe(true);
    expect(await AuthIdentity.countDocuments({ provider: "apple" })).toBe(1);
  });

  it("trả trạng thái Apple tắt trước khi đọc dữ liệu đăng nhập", async () => {
    const { accessToken } = checkDto(await post("google", googleBody()));
    fetchImpl.mockClear();
    for (const env of [{}, { ...providers.env, APPLE_TEAM_ID: "" }]) {
      app = createApp(env);
      for (const result of [await post("apple"), await withBearer(post("identities/apple"), accessToken)]) {
        checkError(result, 503, "APPLE_SIGN_IN_DISABLED");
        expect(result.body.message).toBe("Đăng nhập bằng Apple chưa sẵn sàng. Vui lòng dùng cách đăng nhập khác.");
      }
    }
    expect(fetchImpl.mock.calls.length).toBe(0);
  });

  it("giới hạn trường đầu vào trước khi gọi nhà cung cấp và chỉ dẫn lỗi bằng tiếng Việt", async () => {
    for (const [route, body] of [
      ["google", { ...googleBody(), extra: true }], ["google", { ...googleBody(), clientType: "web" }],
      ["google", { ...googleBody(), idToken: providers.googleToken().padEnd(16385, "a") }],
      ["google", { ...googleBody(), nonce: 123 }],
      ["apple", { ...appleBody(), clientType: "android" }], ["apple", { ...appleBody(), rawNonce: "" }],
      ["apple", { ...appleBody(), authorizationCode: "a".repeat(8193) }],
      ["refresh", { refreshToken: randomUUID(), reason: "silent" }], ["refresh", { refreshToken: {} }],
    ]) checkError(await post(route, body), 400, "VALIDATION_FAILED");
    expect(fetchImpl.mock.calls.length).toBe(0);
    checkError(await post("apple", appleBody({ email_verified: false })), 401, "IDENTITY_INVALID");
    checkError(await post("google", googleBody({ nonce: "incorrect" })), 401, "IDENTITY_INVALID");
    expect(await User.countDocuments()).toBe(0);
  });
});
