import { randomUUID } from "node:crypto";
import { deleteAccountResponse, deletionPreviewResponse } from "@htcoaching/contracts";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createProviders } from "../../../__tests__/providerAuthFixtures.js";
import { clearCollections, createTestUser, setupTestDB, teardownTestDB, withRefreshCsrf } from "../../../__tests__/setup.js";
import AccountDeletionMediaJob from "../../../models/AccountDeletionMediaJob.js";
import AccountDeletionRecord from "../../../models/AccountDeletionRecord.js";
import AuditLog from "../../../models/AuditLog.js";
import AuthIdentity from "../../../models/AuthIdentity.js";
import AuthSession from "../../../models/AuthSession.js";
import FitnessSubscription from "../../../models/FitnessSubscription.js";
import NotificationPreference from "../../../models/NotificationPreference.js";
import Order from "../../../models/Order.js";
import User from "../../../models/User.js";
import Wallet from "../../../models/Wallet.js";
import { ACCOUNT_DELETION_RETAINED_COLLECTIONS } from "../../../services/accountDeletion.service.js";
import { processAccountDeletionMediaJobs } from "../../../services/accountDeletionMedia.service.js";
import { setImageMediaAdapterForTests } from "../../../services/imageMedia.service.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { createAuthSession } from "../../../services/authSession.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import { createV1Router, v1ErrorHandler } from "../index.js";

const me = "/api/v1/me";
const preview = me + "/deletion-preview";
const confirm = { confirm: true, acknowledgedLosses: false };
const providers = createProviders();
let app;
let web;
let phone;
let revoke;
let appleRefresh;
const bearer = (call, access = phone.accessToken) => call.set("Authorization", "Bearer " + access);
const cookies = () => ["accessToken=" + web.accessToken, "refreshToken=" + web.refreshToken];
const remove = (input = confirm, access) => bearer(request(app).delete(me), access).send(input);
const refresh = refreshToken => request(app).post("/api/v1/auth/refresh").send({ refreshToken });
const getPreview = async () => {
  const result = await bearer(request(app).get(preview));
  expect(result.status).toBe(200);
  expect(deletionPreviewResponse.safeParse(result.body).success).toBe(true);
  return result.body.data;
};

beforeAll(setupTestDB);
beforeEach(async () => {
  web = await createTestUser();
  phone = (await createAppSession(web.user, { clientType: "android" })).data;
  appleRefresh = randomUUID();
  revoke = vi.fn(async () => new Response(null, { status: 200 }));
  const fetchImpl = (url, options) => {
    if (url === "https://appleid.apple.com/auth/revoke") return revoke(options);
    if (url === "https://appleid.apple.com/auth/token") return Response.json({ refresh_token: appleRefresh });
    return providers.fetchKeys(url);
  };
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/v1", createV1Router({ env: providers.env, fetchImpl }), v1ErrorHandler);
});
afterEach(async () => {
  setImageMediaAdapterForTests(undefined);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

it("từ chối khách vãng lai, xác thực trộn và xác nhận sai", async () => {
  expect((await request(app).get(preview)).status).toBe(401);
  expect((await request(app).delete(me).send(confirm)).status).toBe(401);
  expect((await bearer(request(app).get(preview)).set("Cookie", cookies())).status).toBe(400);
  expect((await bearer(request(app).get(preview + "?userId=x"))).status).toBe(400);
  for (const input of [{}, { confirm: true }, { ...confirm, confirm: false }, { ...confirm, userId: web.user.id }]) {
    expect((await remove(input)).status).toBe(400);
  }
  expect(await User.countDocuments()).toBe(1);
});

it("dùng chung hạn mức theo tài khoản giữa web và app, tách hai bước xoá", async () => {
  const other = await createTestUser();
  const otherPhone = (await createAppSession(other.user, { clientType: "ios" })).data;
  const webPreview = () => request(app).get(preview).set("Cookie", cookies());
  expect((await webPreview()).status).toBe(200);
  for (let i = 1; i < 20; i++) await getPreview();
  const limitedPreview = await webPreview();
  expect(limitedPreview.status).toBe(429);
  expect(limitedPreview.body).toMatchObject({
    success: false, code: "RATE_LIMITED", message: expect.stringMatching(/xem trước/),
  });
  expect((await bearer(request(app).get(preview), otherPhone.accessToken)).status).toBe(200);

  expect((await request(app).delete(me).set("Cookie", cookies()).send(confirm)).status).toBe(403);
  for (let i = 0; i < 5; i++) expect((await remove({})).status).toBe(400);
  const limitedDelete = await withRefreshCsrf(request(app).delete(me), cookies()).send(confirm);
  expect(limitedDelete.status).toBe(429);
  expect(limitedDelete.body).toMatchObject({
    success: false, code: "RATE_LIMITED", message: expect.stringMatching(/xóa tài khoản/),
  });
  expect((await remove({}, otherPhone.accessToken)).status).toBe(400);
  expect(await User.countDocuments()).toBe(2);
});

it("ghi việc xoá ảnh đại diện cùng giao dịch rồi mới gọi nhà cung cấp", async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("APP_ENV", "test");
  const destroy = vi.fn().mockResolvedValue({ result: "ok" });
  setImageMediaAdapterForTests({ destroy });
  const targetUserId = web.user._id;
  const key = "htcoaching/avatars/test_image-01";
  await User.updateOne({ _id: targetUserId }, {
    avatar: "https://res.cloudinary.com/demo/image/upload/v123/" + key + ".jpg",
  });
  expect((await remove()).status).toBe(200);
  expect(await AccountDeletionMediaJob.countDocuments({
    targetUserId, status: "pending", "asset.storageKey": key, "asset.deliveryType": "upload",
  })).toBe(1);
  expect(await AccountDeletionRecord.countDocuments({ targetUserId, mediaJobsQueued: 1 })).toBe(1);
  expect(destroy).not.toHaveBeenCalled();
  expect(await processAccountDeletionMediaJobs({ targetUserId })).toEqual({ completed: 1, failed: 0 });
  expect(destroy).toHaveBeenCalledWith(key, expect.objectContaining({
    type: "upload", resource_type: "image", invalidate: true,
  }));
});

it("bỏ qua ảnh đại diện Google khi tự xoá tài khoản", async () => {
  await User.updateOne({ _id: web.user._id }, { avatar: "https://lh3.googleusercontent.com/a/avatar" });
  expect((await remove()).status).toBe(200);
  expect(await AccountDeletionMediaJob.countDocuments()).toBe(0);
});

it.each(["admin", "trainer"])("chặn vai trò %s ở cả hai bước", async role => {
  await User.updateOne({ _id: web.user._id }, { role });
  for (const response of [await bearer(request(app).get(preview)), await remove()]) {
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("ACCOUNT_DELETION_NOT_SELF_SERVICE");
    expect(response.body.message).toMatch(/quản trị viên/);
  }
});

it("không tính refresh hay phiên chưa có thời điểm xác thực là đăng nhập gần đây", async () => {
  const filter = { userId: web.user._id, clientType: "android" };
  const old = new Date(Date.now() - 601000);
  await AuthSession.collection.updateOne(filter, { $set: { authenticatedAt: old, createdAt: old } });
  const rotated = await refresh(phone.refreshToken);
  expect(rotated.status).toBe(200);
  phone = rotated.body.data;
  expect((await getPreview()).requiresRecentLogin).toBe(true);
  const denied = await remove();
  expect(denied.status).toBe(403);
  expect(denied.body.code).toBe("REAUTH_REQUIRED");
  await AuthSession.collection.updateOne({ clientType: "web" }, { $unset: { authenticatedAt: 1 } });
  const browser = await withRefreshCsrf(request(app).delete(me), cookies()).send(confirm);
  expect(browser.body.code).toBe("REAUTH_REQUIRED");
  expect(await User.countDocuments()).toBe(1);
});

it("xác thực CSRF theo phiên web, xoá cookie sau thành công", async () => {
  web = await createAuthSession(web.user, { interactive: true });
  const result = await request(app).get(preview).set("Cookie", cookies());
  expect(deletionPreviewResponse.safeParse(result.body).success).toBe(true);
  expect(result.body.data.requiresRecentLogin).toBe(false);
  expect((await request(app).delete(me).set("Cookie", cookies()).send(confirm)).status).toBe(403);
  const response = await withRefreshCsrf(request(app).delete(me), cookies()).send(confirm);
  expect(response.status).toBe(200);
  expect(deleteAccountResponse.safeParse(response.body).success).toBe(true);
  const cleared = response.headers["set-cookie"].filter(value => value.includes("Expires=Thu, 01 Jan 1970"));
  expect(cleared.map(value => value.split("=")[0]).sort()).toEqual(["accessToken", "csrfToken", "refreshToken"]);
  expect(response.headers["x-csrf-token"] === undefined).toBe(true);
  expect((await refresh(phone.refreshToken)).status).toBe(401);
});

const addFitness = userId => FitnessSubscription.create({
  userId, planCode: "fitness_plus_smart", planTitle: "Tăng tốc", billingCycle: "month", amount: 199000,
  startDate: new Date(Date.now() - 10000), endDate: new Date(Date.now() + 86400000),
});

it.each(["ví", "buổi tập", "HT Fitness+"])("kiểm lại %s vừa phát sinh sau khi xem trước", async kind => {
  const userId = web.user._id;
  expect((await getPreview()).walletBalance).toBe(0);
  if (kind === "ví") await Wallet.create({ userId, balance: 50000 });
  if (kind === "buổi tập") await Order.create({ userId, package: "PT", sessions: 2, status: "approved" });
  if (kind === "HT Fitness+") await addFitness(userId);
  const result = await remove();
  expect(result.status).toBe(409);
  expect(result.body.code).toBe("DELETION_LOSS_NOT_ACKNOWLEDGED");
  expect(await AuthSession.countDocuments()).toBe(2);
  expect(await AccountDeletionRecord.countDocuments()).toBe(0);
});

it("giữ chứng từ, xoá dữ liệu cá nhân và mọi phiên, chỉ ghi một lần tự xoá", async () => {
  const userId = web.user._id;
  await Wallet.create({ userId, balance: 90000 });
  await Order.create({ userId, package: "PT 10", sessions: 2, status: "approved", note: "Nội bộ" });
  await addFitness(userId);
  await NotificationPreference.create({ recipientId: userId });
  const info = await getPreview();
  expect(info).toMatchObject({
    walletBalance: 90000, packages: [{ package: "PT 10", sessions: 2 }],
    fitnessPlus: { planTitle: "Tăng tốc" }, requiresRecentLogin: false,
  });
  expect(info.retainedGroups).toHaveLength(ACCOUNT_DELETION_RETAINED_COLLECTIONS.length);
  const yes = { ...confirm, acknowledgedLosses: true };
  const response = await remove(yes);
  expect(response.status).toBe(200);
  expect(deleteAccountResponse.safeParse(response.body).success).toBe(true);
  expect(response.headers["set-cookie"] === undefined).toBe(true);
  expect(await User.countDocuments()).toBe(0);
  expect(await AuthSession.countDocuments()).toBe(0);
  expect(await NotificationPreference.countDocuments()).toBe(0);
  expect(await Order.countDocuments({ userId, sessions: 2 })).toBe(1);
  expect(await Wallet.countDocuments({ userId, balance: 90000 })).toBe(1);
  expect(await FitnessSubscription.countDocuments({ userId })).toBe(1);
  expect(await AccountDeletionRecord.countDocuments({ actorId: userId, targetUserId: userId, actorRole: "user" })).toBe(1);
  expect(await AuditLog.countDocuments({ actorId: userId, action: "self_delete_account" })).toBe(1);
  expect((await remove(yes)).status).toBe(401);
  expect((await refresh(phone.refreshToken)).status).toBe(401);
  expect((await request(app).get(me).set("Cookie", cookies())).status).toBe(401);
  expect(revoke.mock.calls.length).toBe(0);
});

it.each([200, 503])("chỉ gọi Apple sau giao dịch, thu hồi một lần khi Apple trả %d", async status => {
  const log = vi.spyOn(safeLog, "warn").mockImplementation(() => {});
  const login = await request(app).post("/api/v1/auth/apple").send({
    identityToken: providers.appleToken(), authorizationCode: randomUUID(),
    rawNonce: providers.rawNonce, clientType: "ios", fullName: "An",
  });
  expect(login.status).toBe(200);
  phone = login.body.data;
  const userId = phone.user.id;
  let committed = false;
  revoke.mockImplementation(async () => {
    committed = !(await User.exists({ _id: userId }));
    return new Response(null, { status });
  });
  const results = await Promise.all([remove(), remove()]);
  expect(results.map(result => result.status).sort()).toEqual([200, 401]);
  expect(committed).toBe(true);
  expect(revoke.mock.calls.length).toBe(1);
  expect(revoke.mock.calls[0][0].body.get("token") === appleRefresh).toBe(true);
  expect(JSON.stringify(log.mock.calls).includes(appleRefresh)).toBe(false);
  expect(log.mock.calls.some(([event]) => event === "apple_revocation_failed")).toBe(status === 503);
  expect(await AuditLog.countDocuments({ targetId: userId, action: "apple_revocation_failed" })).toBe(status === 503 ? 1 : 0);
  expect(await AuthIdentity.countDocuments({ userId })).toBe(0);
  expect(await User.countDocuments({ _id: web.user.id })).toBe(1);
});
