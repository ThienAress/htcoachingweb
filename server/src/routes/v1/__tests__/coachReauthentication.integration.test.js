import { createHash, randomUUID } from "node:crypto";
import { authResponse, checkinDeleteResponse, errorEnvelope } from "@htcoaching/contracts";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

import { createProviders } from "../../../__tests__/providerAuthFixtures.js";
import {
  clearCollections, createTestApp, setupTestDB, teardownTestDB, withAuth,
} from "../../../__tests__/setup.js";
import AuthIdentity from "../../../models/AuthIdentity.js";
import AuthSession from "../../../models/AuthSession.js";
import Checkin from "../../../models/Checkin.js";
import Order from "../../../models/Order.js";
import User from "../../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../../observability/metrics.js";
import { createAuthSession } from "../../../services/authSession.service.js";
import { createAppSession, refreshAppSession } from "../../../services/authSessionApp.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import { createV1Router, v1ErrorHandler } from "../index.js";

const path = "/api/v1/auth/reauthentications";
const now = Math.floor(Date.now() / 1000) * 1000;
const setAge = ms => vi.setSystemTime(now + ms);
const providers = createProviders();
const app = createTestApp();
app.use("/api/v1", createV1Router({ env: providers.env, fetchImpl: providers.fetchKeys }), v1ErrorHandler);
const authorized = (req, data) => req.set("Authorization", "Bearer " + data.accessToken);
const nonceFor = data => createHash("sha256").update("reauth:" + jwt.decode(data.accessToken).sid).digest("base64url");
const google = claims => {
  const nonce = nonceFor(first);
  return { provider: "google", idToken: providers.googleToken({ nonce, ...claims }), nonce };
};
const apple = claims => {
  const rawNonce = nonceFor(first);
  const nonce = createHash("sha256").update(rawNonce).digest("hex");
  return { provider: "apple", identityToken: providers.appleToken({ nonce, ...claims }), rawNonce };
};
const reauth = (data, body = google()) => authorized(request(app).post(path), data).send(body);
const me = data => authorized(request(app).get("/api/v1/me"), data);
const rejected = (res, code, status = 403) => {
  expect(res.status).toBe(status);
  expect(errorEnvelope.safeParse(res.body).success).toBe(true);
  expect(res.body.code).toBe(code);
};
const start = async user => (await createAppSession(user, { clientType: "ios", deviceLabel: "Máy tập" })).data;
let admin, first, order, checkin;
const remove = data => authorized(request(app).delete("/api/v1/check-ins/" + checkin.id), data);

beforeAll(async () => {
  await setupTestDB();
  await Promise.all([AuthIdentity.init(), AuthSession.init(), User.init()]);
});
beforeEach(async () => {
  resetMetricsForTests();
  vi.useFakeTimers({ toFake: ["Date"] });
  setAge(0);
  vi.stubEnv("APP_CHECKIN_ENABLED", "true");
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", "");
  admin = await User.create({ name: "Quản trị", role: "admin", email: providers.claims("google").email });
  await AuthIdentity.create({ userId: admin.id, provider: "google", subject: providers.claims("google").sub });
  first = await start(admin);
  order = await Order.create({
    userId: admin.id, trainerId: admin.id, name: "Bình", package: "Cá nhân",
    status: "approved", sessions: 1, totalSessions: 2,
  });
  checkin = await Checkin.create({
    orderId: order.id, name: order.name, package: order.package, remainingSessions: 1,
    muscle: "Ngực", time: new Date(), clientRequestId: randomUUID(),
  });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

it.each([0, 299999, 300000])("admin được hoàn một buổi khi đã xác thực cách đây %i ms", async age => {
  setAge(age);
  const response = await remove(first);
  expect(response.status).toBe(200);
  expect(checkinDeleteResponse.parse(response.body).data.refundedSessions).toBe(1);
  expect((await Order.findById(order.id)).sessions).toBe(2);
});

it("quá năm phút kể cả sau refresh phải xác thực đúng người, thay đúng phiên rồi mới xóa", async () => {
  const elsewhere = await start(admin);
  setAge(300001);
  rejected(await remove(first), "REAUTH_REQUIRED");
  const rotated = (await refreshAppSession(first.refreshToken)).data;
  rejected(await remove(rotated), "REAUTH_REQUIRED");
  expect((await Order.findById(order.id)).sessions).toBe(1);
  const response = await reauth(rotated);
  expect(response.status).toBe(200);
  expect(authResponse.safeParse(response.body).success).toBe(true);
  const current = response.body.data;
  expect(current.user.id === admin.id).toBe(true);
  expect(jwt.decode(current.accessToken).auth_time).toBe(now / 1000 + 300);
  expect(await AuthSession.countDocuments({ userId: admin.id, revokedAt: null })).toBe(2);
  expect((await AuthSession.findById(jwt.decode(current.accessToken).sid)).deviceLabel).toBe("Máy tập");
  expect((await me(elsewhere)).status).toBe(200);
  rejected(await me(first), "SESSION_INVALID", 401);
  rejected(await me(rotated), "SESSION_INVALID", 401);
  await expect(refreshAppSession(rotated.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
  expect((await remove(current)).status).toBe(200);
  expect((await Order.findById(order.id)).sessions).toBe(2);
});

it("không khởi tạo hay đổi tài khoản khi danh tính Google khác, kể cả trùng email", async () => {
  setAge(330000);
  const user = await User.create({ name: "Khác", email: randomUUID() + "@example.com" });
  const sub = randomUUID();
  await AuthIdentity.create({ userId: user.id, provider: "google", subject: sub });
  for (const subject of [sub, randomUUID()]) {
    rejected(await reauth(first, google({ sub: subject })), "REAUTH_ACCOUNT_MISMATCH");
  }
  expect(await AuthSession.countDocuments()).toBe(1);
  expect(await AuthIdentity.countDocuments()).toBe(2);
  expect(await User.countDocuments()).toBe(2);
  expect((await me(first)).status).toBe(200);
  rejected(await remove(first), "REAUTH_REQUIRED");
});

it("Google chờ duyệt dùng đúng liên kết như đăng nhập, không nâng thành liên kết chính thức", async () => {
  await AuthIdentity.updateOne({ userId: admin.id }, {
    status: "pending", emailAtLink: admin.email, linkedAt: null,
  });
  setAge(310000);
  rejected(await reauth(first, google({ email: randomUUID() + "@example.com" })), "REAUTH_ACCOUNT_MISMATCH");
  expect((await reauth(first)).status).toBe(200);
  expect((await AuthIdentity.findOne({ userId: admin.id })).status).toBe("pending");
});

it("Apple xác minh chữ ký, nonce và iat mới kể cả khi không có email", async () => {
  await AuthIdentity.create({ userId: admin.id, provider: "apple", subject: providers.claims("apple").sub });
  setAge(315000);
  for (const proof of [
    apple({ nonce: randomUUID() }), apple({ iat: undefined }), apple({ iat: now / 1000 + 5 }),
    google({ nonce: randomUUID() }), google({ iat: now / 1000 + 1 }), google({ iat: now / 1000 + 376 }),
    { ...google(), idToken: providers.appleToken() },
  ]) {
    rejected(await reauth(first, proof), "REAUTH_INVALID");
  }
  const proof = apple({ email: undefined, email_verified: undefined });
  const result = await reauth(first, proof);
  expect(result.status).toBe(200);
  rejected(await reauth(result.body.data, proof), "REAUTH_INVALID");
  expect((await remove(result.body.data)).status).toBe(200);
});

it.each(["google", "apple"])("%s chỉ thay phiên đã yêu cầu bằng chứng, kể cả khi cùng quản trị viên", async provider => {
  if (provider === "apple") {
    await AuthIdentity.create({ userId: admin.id, provider, subject: providers.claims("apple").sub });
  }
  const second = await start(admin);
  setAge(310000);
  const proof = provider === "google" ? google() : apple();
  expect((await reauth(first, proof)).status).toBe(200);
  rejected(await reauth(second, proof), "REAUTH_INVALID");
  const field = provider === "google" ? "nonce" : "rawNonce";
  rejected(await reauth(second, { ...proof, [field]: nonceFor(second) }), "REAUTH_INVALID");
  expect((await me(second)).status).toBe(200);
});

it("từ chối claim nonce bị thiếu, nonce tự chọn và nonce gửi kèm sai", async () => {
  setAge(310000);
  for (const proof of [
    google({ nonce: undefined }), apple({ nonce: undefined }),
    { ...google(), nonce: randomUUID() }, { ...apple(), rawNonce: randomUUID() },
    { ...google(), nonce: providers.rawNonce, idToken: providers.googleToken() },
    { ...apple(), rawNonce: providers.rawNonce, identityToken: providers.appleToken() },
  ]) {
    rejected(await reauth(first, proof), "REAUTH_INVALID");
  }
  expect((await me(first)).status).toBe(200);
});

it.each([-120, 60])("chấp nhận iat lệch %i giây ở biên cho phép", async offset => {
  setAge(310000);
  const proof = google({ iat: now / 1000 + 310 + offset });
  expect((await reauth(first, proof)).status).toBe(200);
});

it.each([-121, 61])("từ chối iat lệch %i giây ngoài biên", async offset => {
  setAge(310000);
  rejected(await reauth(first, google({ iat: now / 1000 + 310 + offset })), "REAUTH_INVALID");
});

it("chỉ ghi nhà cung cấp và lý do cho mỗi lần từ chối xác thực lại", async () => {
  setAge(310000);
  const log = vi.spyOn(safeLog, "security").mockImplementation(() => {});
  rejected(await reauth(first, apple({ nonce: undefined })), "REAUTH_INVALID");
  expect(getMetricsSnapshot().counters["auth.reauth_rejected"]).toBe(1);
  rejected(await reauth(first, google({ sub: randomUUID() })), "REAUTH_ACCOUNT_MISMATCH");
  expect(getMetricsSnapshot().counters["auth.reauth_rejected"]).toBe(2);
  expect((await reauth(first)).status).toBe(200);
  expect(getMetricsSnapshot().counters["auth.reauth_rejected"]).toBe(2);
  expect(log.mock.calls).toEqual([
    ["auth.reauth_rejected", { provider: "apple", reason: "REAUTH_INVALID" }],
    ["auth.reauth_rejected", { provider: "google", reason: "REAUTH_ACCOUNT_MISMATCH" }],
  ]);
});

it("đòi Bearer admin còn quyền, đúng cờ, không nhận id, nền tảng hay thông tin tùy ý", async () => {
  setAge(310000);
  rejected(await request(app).post(path).send(google()), "SESSION_INVALID", 401);
  const web = await createAuthSession(admin);
  rejected(await withAuth(request(app).post(path), web.accessToken).send(google()), "SESSION_INVALID", 401);
  for (const patch of [{ nonce: undefined }, { userId: admin.id }, { clientType: "ios" }]) {
    rejected(await reauth(first, { ...google(), ...patch }), "VALIDATION_FAILED", 400);
  }
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  rejected(await reauth(first), "APP_CHECKIN_DISABLED");
  vi.stubEnv("APP_CHECKIN_ENABLED", "true");
  await User.updateOne({ _id: admin.id }, { role: "trainer" });
  rejected(await reauth(first), "FORBIDDEN");
});

it("hai lần xác thực đồng thời ở giới hạn thiết bị chỉ thay đúng một phiên", async () => {
  const other = [];
  for (let i = 0; i < 9; i++) other.push(await start(admin));
  setAge(310000);
  const results = await Promise.all([reauth(first), reauth(first)]);
  expect(results.map(res => res.status).sort()).toEqual([200, 401]);
  expect(await AuthSession.countDocuments({ revokedAt: null })).toBe(10);
  expect(await AuthSession.countDocuments({ revokeReason: "session_limit" })).toBe(0);
  for (const data of other) expect((await me(data)).status).toBe(200);
  rejected(await me(first), "SESSION_INVALID", 401);
});

it("ghi phiên mới thất bại thì giao dịch giữ phiên ban đầu, không hoàn buổi", async () => {
  setAge(310000);
  vi.spyOn(AuthSession, "create").mockRejectedValueOnce(new Error("storage unavailable"));
  rejected(await reauth(first), "INTERNAL_ERROR", 500);
  expect(await AuthSession.countDocuments({ revokedAt: null })).toBe(1);
  expect((await me(first)).status).toBe(200);
  rejected(await remove(first), "REAUTH_REQUIRED");
});
