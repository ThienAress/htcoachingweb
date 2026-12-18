import { randomUUID } from "node:crypto";
import * as schemas from "@htcoaching/contracts";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import Checkin from "../../../models/Checkin.js";
import Order from "../../../models/Order.js";
import TrainingSchedule from "../../../models/TrainingSchedule.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { createInAppNotification } from "../../../services/inAppNotification.service.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.use("/api/v1", v1Router, v1ErrorHandler);
const call = (method, path) => request(app)[method]("/api/v1" + path);
const day = "/today/2030-01-02";
const prompt = "/today/prompt-eligibility";
const training = "/me/training";
const inbox = "/notifications";
const all = inbox + "/read-all";
const preferences = inbox + "/preferences";
const read = id => inbox + "/" + id + "/read";
let web;
let access;
const send = (method, path) => call(method, path).set("Authorization", "Bearer " + access);
const data = (response, schema) => {
  expect(response.status).toBe(200);
  expect(schema.safeParse(response.body).success).toBe(true);
  expect(JSON.stringify(response.body)).not.toMatch(/"(_id|__v|email|userId|actorId|trainerId|orderId|targetId|dedupeKey|price|clientRequestId)":/);
  return response.body.data;
};

beforeAll(setupTestDB);
beforeEach(async () => {
  web = await createTestUser();
  access = (await createAppSession(web.user, { clientType: "ios" })).data.accessToken;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clearCollections();
});
afterAll(teardownTestDB);

it("tám thao tác chỉ nhận Bearer và kiểm tra đầu vào theo route", async () => {
  const routes = [
    ["get", day, "/today/2030-02-30"], ["get", prompt, prompt + "?other=1"],
    ["get", training, training + "?limit=101"], ["get", inbox, inbox + "?limit=51"],
    ["post", read(web.user.id), read("invalid")], ["post", all, all + "?userId=other"],
    ["get", preferences, preferences + "?id=1"], ["put", preferences, preferences],
  ];
  for (const [method, path, invalid] of routes) {
    expect((await call(method, path)).status, path).toBe(401);
    expect((await withAuth(call(method, path), web.accessToken)).status, path).toBe(401);
    expect((await send(method, invalid)).status, invalid).toBe(400);
  }
  for (const query of ["?status=read", "?page=0", "?limit=1&limit=2", "?recipientId=x"]) {
    expect((await send("get", inbox + query)).status).toBe(400);
  }
});

it("giữ cổng tính năng của web cho Hôm nay và thông báo", async () => {
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "false");
  for (const path of [day, prompt, inbox, preferences]) expect((await send("get", path)).status).toBe(503);
  expect((await send("post", all)).status).toBe(503);
  expect((await send("get", training)).status).toBe(200);
});

it("phản ánh kế hoạch, lịch tiếp theo và trạng thái chưa có gói từ service web", async () => {
  const empty = data(await send("get", day), schemas.todayResponse);
  expect(empty.accessMode).toBe("blocked");
  expect(empty.nextSchedule).toBeNull();
  const { user: trainer } = await createTestUser({ role: "trainer" });
  await Order.create({ userId: web.user._id, trainerId: trainer._id, status: "approved", sessions: 4, totalSessions: 5 });
  await TrainingSchedule.create({
    trainerId: trainer._id, clientId: web.user._id, clientName: web.user.name,
    occurrenceDateKey: "2030-01-02", dayOfWeek: 2, startTime: "08:00", endTime: "09:00",
    startAt: new Date("2030-01-02T01:00:00Z"), endAt: new Date("2030-01-02T02:00:00Z"),
    exerciseType: "Strength", expiresAt: new Date("2031-01-01T00:00:00Z"),
  });
  const result = data(await send("get", day), schemas.todayResponse);
  expect(result.accessMode).toBe("coaching");
  expect(result.nextSchedule?.exerciseType).toBe("Strength");
  expect(data(await send("get", prompt), schemas.promptEligibilityResponse).eligible).toBe(true);
});

it("trả tổng lượt, giới hạn lịch sử và không lẫn dữ liệu gói của người khác", async () => {
  const { user: other } = await createTestUser();
  for (const owner of [web.user, other]) {
    const order = await Order.create({
      userId: owner._id, status: "approved", package: "PT 10", totalSessions: 10, sessions: 8, note: "Nội bộ",
    });
    for (const remainingSessions of [9, 8]) {
      await Checkin.create({
        orderId: order._id, name: owner.name, clientRequestId: randomUUID(), package: "PT 10",
        muscle: "Vai", time: new Date(), remainingSessions, note: "Đã tập",
      });
    }
  }
  const result = data(await send("get", training + "?limit=1"), schemas.trainingResponse);
  expect(result.packages).toEqual([{ package: "PT 10", totalSessions: 10, sessions: 8 }]);
  expect(result.total).toBe(2);
  expect(result.checkins).toHaveLength(1);
  expect(result.checkins[0]).toMatchObject({ muscle: "Vai", note: "Đã tập", remainingSessions: 8 });
});

it("lọc, phân trang và đánh dấu đã đọc trong phạm vi người nhận", async () => {
  const { user: other } = await createTestUser();
  const create = async recipientId => (await createInAppNotification({
    recipientId, clientId: recipientId, targetId: recipientId,
    type: "weekly_reviewed", targetType: "weekly_checkin", dedupeKey: randomUUID(),
  })).notification.id;
  const foreign = await create(other._id);
  const own = await create(web.user._id);
  await create(web.user._id);
  const page = data(await send("get", inbox + "?status=unread&page=2&limit=1"), schemas.notificationsResponse);
  expect(page.pagination).toEqual({ limit: 1, page: 2, total: 2 });
  expect(page.unreadCount).toBe(2);
  expect(page.items).toHaveLength(1);
  expect((await send("post", read(foreign))).status).toBe(404);
  expect(data(await send("post", read(own)), schemas.notificationReadResponse).readAt).toBeTruthy();
  expect(data(await send("post", all), schemas.notificationsReadAllResponse).updated).toBe(1);
  expect(data(await send("get", inbox + "?status=unread"), schemas.notificationsResponse).unreadCount).toBe(0);
  access = (await createAppSession(other, { clientType: "android" })).data.accessToken;
  expect(data(await send("get", inbox), schemas.notificationsResponse).unreadCount).toBe(1);
});

it("cài đặt dùng chung revision và điều kiện nhận email", async () => {
  const schema = schemas.notificationPreferencesResponse;
  const initial = data(await send("get", preferences), schema);
  const body = { expectedRevision: initial.revision, comments: false, weekly: false, journal: true, inAppEnabled: true };
  const update = patch => send("put", preferences).send({ ...body, ...patch });
  expect((await update({ emailEligible: true })).status).toBe(400);
  expect((await update({ checkinEmail: true })).status).toBe(403);
  expect(data(await update(), schema)).toMatchObject({ revision: 1, comments: false });
  expect((await update()).status).toBe(409);
  expect(data(await send("get", preferences), schema).weekly).toBe(false);
});
