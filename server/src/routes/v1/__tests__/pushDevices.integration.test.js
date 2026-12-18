import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { pushDeviceResponse } from "@htcoaching/contracts";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import AuthSession from "../../../models/AuthSession.js";
import PushDevice from "../../../models/PushDevice.js";
import InAppNotification from "../../../models/InAppNotification.js";
import NotificationPreference from "../../../models/NotificationPreference.js";
import Order from "../../../models/Order.js";
import DailyJournal from "../../../models/DailyJournal.js";
import { createAuthSession } from "../../../services/authSession.service.js";
import { createAppSession, refreshAppSession } from "../../../services/authSessionApp.service.js";
import { createInAppNotification, withNotificationTransaction } from "../../../services/inAppNotification.service.js";
import { createCoachingComment } from "../../../services/coachingComment.service.js";
import { setPushFetchForTests, sendExpoBatches } from "../../../services/pushNotification.service.js";
import { deleteAccountData } from "../../../services/accountDeletion.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import authRoutes from "../../auth.routes.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.use("/api/auth", authRoutes);
app.use("/api/v1", v1Router, v1ErrorHandler);
const current = "/api/v1/push-devices/current";
const sessions = "/api/v1/auth/sessions";
const authorize = (call, login) => call.set("Authorization", "Bearer " + login.data.accessToken);
const token = () => "ExpoPushToken[" + randomUUID() + "]";
const device = () => ({ platform: "ios", expoPushToken: token() });
const register = (login, body = device()) => authorize(request(app).put(current), login).send(body);
const login = user => createAppSession(user, { clientType: "ios" });
const response = data => ({ ok: true, json: async () => ({ data }) });
const send = vi.fn(async (_, { body }) => response(JSON.parse(body).map(() => ({ status: "ok" }))));
let first;
let second;
let client;
let other;
const message = () => ({
  recipientId: first.user.id, clientId: first.user.id, actorId: second.user.id,
  type: "coaching_comment_created", targetType: "coaching_comment",
  targetId: new mongoose.Types.ObjectId(), dedupeKey: randomUUID(), clientName: "Khách thử",
});
const pushCount = async user => PushDevice.countDocuments({ userId: user.id, enabled: true });

beforeAll(async () => {
  await setupTestDB();
  await PushDevice.init();
});
beforeEach(async () => {
  setPushFetchForTests(send);
  first = await createTestUser();
  second = await createTestUser({ email: "trainer-push@example.com", role: "trainer" });
  client = await login(first.user);
  other = await login(second.user);
});
afterEach(async () => {
  setPushFetchForTests(null);
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  await clearCollections();
});
afterAll(teardownTestDB);

it("chỉ nhận phiên app, kiểm tra định dạng, không lộ mã, chuyển chủ và huỷ lặp được", async () => {
  for (const method of ["put", "delete"]) {
    expect((await request(app)[method](current)).status).toBe(401);
    expect((await withAuth(request(app)[method](current), first.accessToken)).status).toBe(401);
    expect((await authorize(request(app)[method](current + "?userId=x"), client)).status).toBe(400);
  }
  expect((await register(client, { ...device(), expoPushToken: "abc" })).status).toBe(400);
  expect((await register(client, { ...device(), platform: "android" })).status).toBe(400);
  const data = device();
  const [a, b] = await Promise.all([register(client, data), register(client, data)]);
  for (const r of [a, b]) expect(pushDeviceResponse.parse(r.body).data).toEqual({ enabled: true });
  expect(await PushDevice.countDocuments()).toBe(1);
  expect((await PushDevice.findOne().lean()).expoPushToken).toBeUndefined();
  expect((await register(client)).status).toBe(200);
  expect(await pushCount(first.user)).toBe(1);
  await register(client, data);
  await register(other, data);
  expect(await pushCount(first.user)).toBe(0);
  expect(await pushCount(second.user)).toBe(1);
  for (const session of [client, other, other]) {
    const r = await authorize(request(app).delete(current), session);
    expect(pushDeviceResponse.parse(r.body).data).toEqual({ enabled: false });
    if (session === client) expect(await pushCount(second.user)).toBe(1);
  }
  expect(await pushCount(second.user)).toBe(0);
});

it("đăng xuất và thu hồi một hay nhiều phiên bằng web hoặc v1", async () => {
  await register(client);
  await register(other);
  const web = await createAuthSession(first.user);
  const iosId = async () => (await PushDevice.findOne({ userId: first.user.id })).authSessionId;
  expect((await withAuth(request(app).delete("/api/auth/sessions/" + await iosId()), web.accessToken)).status).toBe(200);
  expect(await pushCount(first.user)).toBe(0);
  const currentLogin = await login(first.user);
  await register(currentLogin);
  const id = await iosId();
  const spare = await login(first.user);
  await register(spare);
  expect((await authorize(request(app).delete(sessions + "/" + id), spare)).status).toBe(200);
  expect(await pushCount(first.user)).toBe(1);
  await register(await login(first.user));
  expect((await authorize(request(app).delete(sessions), spare)).status).toBe(200);
  expect(await pushCount(first.user)).toBe(1);
  const web2 = await createAuthSession(first.user);
  expect((await withAuth(request(app).delete("/api/auth/sessions"), web2.accessToken)).status).toBe(200);
  expect(await pushCount(first.user)).toBe(0);
  expect((await authorize(request(app).post("/api/v1/auth/logout"), other)).status).toBe(200);
  expect(await pushCount(second.user)).toBe(0);
});

it("phát hiện phát lại, hết hạn, xoá tài khoản và không xoá nhầm người", async () => {
  await register(client);
  await register(other);
  await refreshAppSession(client.data.refreshToken);
  await expect(refreshAppSession(client.data.refreshToken)).rejects.toMatchObject({ status: 401 });
  expect(await pushCount(first.user)).toBe(0);
  await register(await login(first.user));
  await AuthSession.updateMany({ userId: first.user.id }, { $set: { idleExpiresAt: new Date(0) } });
  await createInAppNotification(message());
  expect(send).not.toHaveBeenCalled();
  const { id } = first.user;
  await deleteAccountData({ userId: id, actorId: id, actorRole: "user" });
  expect(await PushDevice.countDocuments({ userId: id })).toBe(0);
  expect(await pushCount(second.user)).toBe(1);
});

it("chỉ gửi một lần sau khi ghi, đúng thiết bị và đúng nhóm tuỳ chọn", async () => {
  const a = device();
  const b = device();
  await register(client, a);
  await register(await login(first.user), b);
  await register(other);
  const input = message();
  const notification = await createInAppNotification(input);
  await createInAppNotification(input);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const sent = JSON.parse(send.mock.calls[0][1].body);
  expect(sent.length).toBe(2);
  expect(sent.every(item => [a.expoPushToken, b.expoPushToken].includes(item.to))).toBe(true);
  for (const { to, ...item } of sent) {
    expect(item).toEqual({
      title: "HT Coaching", body: "Bạn có thông báo mới",
      data: { notificationId: String(notification.notification._id), route: "/notifications" },
    });
  }
  const pref = await NotificationPreference.create({ recipientId: first.user.id, comments: false });
  expect((await createInAppNotification(message())).suppressed).toBe(true);
  await pref.updateOne({ inAppEnabled: false, comments: true });
  expect((await createInAppNotification(message())).suppressed).toBe(true);
  expect(send).toHaveBeenCalledTimes(1);
});

it.each([
  ["weekly_reviewed", "weekly_checkin", "2026-12-14", "/journal?dateKey=2026-12-14&section=weekly"],
  ["weekly_reviewed", "weekly_checkin", "", "/notifications"],
  ["body_assessment_published", "body_assessment", "", "/progress?section=composition"],
])("chỉ gửi đích được phép cho %s %s %s", async (type, targetType, contextDateKey, route) => {
  await register(client);
  const saved = await createInAppNotification({ ...message(), type, targetType, contextDateKey });
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [sent] = JSON.parse(send.mock.calls[0][1].body);
  expect(sent.data).toEqual({ notificationId: String(saved.notification._id), route });
  expect(sent.body).toBe("Bạn có thông báo mới");
});

it("không gửi khi rollback, nhận xét HLV gửi sau commit và mở đúng ngày", async () => {
  vi.stubEnv("TODAY_COMMENT_WRITES_ENABLED", "true");
  await register(client);
  const session = await mongoose.startSession();
  try {
    await expect(withNotificationTransaction(session, async notify => {
      await notify({ ...message(), session });
      expect(send).not.toHaveBeenCalled();
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
  } finally {
    await session.endSession();
  }
  expect(await InAppNotification.countDocuments()).toBe(0);
  const { user } = first;
  await Order.create({
    userId: user.id, trainerId: second.user.id, name: user.name, email: user.email,
    package: "PT", sessions: 5, totalSessions: 5, status: "approved",
  });
  const journal = await DailyJournal.create({ clientId: user.id, dateKey: "2026-12-18" });
  await createCoachingComment({
    actor: { id: second.user.id, role: "trainer", canActAsTrainer: true },
    targetType: "daily_journal", targetId: journal.id, body: "Nội dung riêng tư", requestId: randomUUID(),
  });
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [sent] = JSON.parse(send.mock.calls[0][1].body);
  expect(sent.data.route).toBe("/meals?dateKey=2026-12-18");
  expect(sent.body).toBe("Bạn có thông báo mới");
  expect(await InAppNotification.exists({ _id: sent.data.notificationId })).toBeTruthy();
});

it("vô hiệu mã bị từ chối, lỗi mạng không làm mất thông báo hoặc lộ dữ liệu", async () => {
  const warn = vi.spyOn(safeLog, "warn").mockImplementation(() => {});
  const body = device();
  await register(client, body);
  send.mockResolvedValueOnce(response([{ status: "error", details: { error: "DeviceNotRegistered" } }]));
  await createInAppNotification(message());
  await vi.waitFor(async () => expect(await pushCount(first.user)).toBe(0));
  await register(client);
  send.mockRejectedValueOnce(new Error(body.expoPushToken));
  expect((await createInAppNotification(message())).created).toBe(true);
  await vi.waitFor(() => expect(warn).toHaveBeenCalled());
  expect(JSON.stringify(warn.mock.calls).includes(body.expoPushToken)).toBe(false);
  expect(await InAppNotification.countDocuments()).toBe(2);
});

it("phản hồi Expo cũ không tắt thiết bị đã chuyển chủ", async () => {
  const body = device();
  await register(client, body);
  const stale = await PushDevice.findOne().select("+expoPushToken").lean();
  await register(other, body);
  send.mockResolvedValueOnce(response([{ status: "error", details: { error: "DeviceNotRegistered" } }]));
  await sendExpoBatches([stale], { notificationId: randomUUID(), route: "/notifications" });
  expect(await pushCount(second.user)).toBe(1);
  expect(await pushCount(first.user)).toBe(0);
});

it("giới hạn phiên loại cả mã thiết bị cũ", async () => {
  await register(client);
  await AuthSession.updateMany({ userId: first.user.id }, { $set: { lastUsedAt: new Date(0) } });
  for (let i = 0; i < 10; i++) await login(first.user);
  expect(await pushCount(first.user)).toBe(0);
});

it("chia lô tối đa 100 thông báo", async () => {
  const devices = Array.from({ length: 201 }, device);
  await sendExpoBatches(devices, { notificationId: String(first.user.id), route: "/notifications" });
  expect(send.mock.calls.map(([, options]) => JSON.parse(options.body).length)).toEqual([100, 100, 1]);
});
