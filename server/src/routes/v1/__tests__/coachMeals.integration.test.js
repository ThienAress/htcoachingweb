import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  coachMealFeedResponse, coachMealResponse, coachMealReadResponse, commentResponse,
  commentThreadResponse, mealPhotoUrlResponse,
} from "@htcoaching/contracts";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import CoachingComment from "../../../models/CoachingComment.js";
import CoachingCommentRevision from "../../../models/CoachingCommentRevision.js";
import DailyJournal from "../../../models/DailyJournal.js";
import InAppNotification from "../../../models/InAppNotification.js";
import MealPhoto from "../../../models/MealPhoto.js";
import Order from "../../../models/Order.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import User from "../../../models/User.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { newMealStorageKey, setImageMediaAdapterForTests } from "../../../services/imageMedia.service.js";
import { createInAppNotification } from "../../../services/inAppNotification.service.js";
import { setPushFetchForTests } from "../../../services/pushNotification.service.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.set("trust proxy", 1);
let testNumber = 0;
app.use("/api/v1", v1Router, v1ErrorHandler);
const root = "/api/v1/coach-meals";
const dateKey = "2026-12-18";
const sign = vi.fn(async () => "https://media.invalid/photo");
const send = vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ status: "ok" }] }) }));
const totals = { protein: 18, carb: 25, fat: 4, calories: 208 };

const account = async (name, role = "user") => {
  const { user, accessToken } = await createTestUser({ name, role, email: randomUUID() + "@example.com" });
  const appSession = await createAppSession(user, { clientType: "ios" });
  const auth = call => call.set("Authorization", "Bearer " + appSession.data.accessToken)
    .set("X-Forwarded-For", "192.0.2." + testNumber);
  return { id: user.id, email: user.email, name: user.name, auth, accessToken,
    get: (path = "") => auth(request(app).get(root + path)),
    post: (path, body) => auth(request(app).post(root + path)).send(body),
    rights: () => auth(request(app).get("/api/v1/coach-capabilities")).set("X-App-Meal-Features", "1"),
  };
};
const assign = (user, trainer) => Order.create({
  userId: user.id, trainerId: trainer?.id ?? null, name: user.name, email: user.email,
  package: "PT", sessions: 5, totalSessions: 5, status: "approved",
});
const entry = (extra = {}) => ({
  entryId: randomUUID(), mode: "manual", status: "eaten", recordedAt: new Date(),
  labelSnapshot: "Bữa phụ", mealName: "Bún riêu", description: "Thêm rau", note: "Ghi chú riêng", ...extra,
});
const report = (user, day = dateKey, entries = [entry()], submittedAt = new Date()) => DailyJournal.create({
  clientId: user.id, dateKey: day, notes: { private: "Bí mật" },
  nutrition: { entries, submittedAt },
});
const notice = (recipientId, type = "nutrition_submitted") => createInAppNotification({
  recipientId, type, actorId: client.id, clientId: client.id, contextDateKey: dateKey,
  targetId: journal.id, targetType: "daily_journal", dedupeKey: randomUUID(),
});
const comment = () => ({ requestId: randomUUID(), body: "Bữa trưa đủ chất." });

let client, coach, other, order, journal, path, photo;
beforeAll(async () => {
  await setupTestDB();
  await Promise.all([CoachingCommentRevision.init(), InAppNotification.init(), DailyJournal.init()]);
});
beforeEach(async () => {
  testNumber++;
  setPushFetchForTests(send);
  setImageMediaAdapterForTests({ sign });
  vi.stubEnv("TODAY_COMMENT_WRITES_ENABLED", "true");
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  vi.stubEnv("APP_COACH_MEAL_FEED_ENABLED", "true");
  vi.stubEnv("APP_COACH_MEAL_FEED_TRAINER_IDS", "*");
  client = await account("Bảo Anh");
  coach = await account("Minh", "trainer");
  other = await account("Tâm", "trainer");
  order = await assign(client, coach);
  photo = await MealPhoto.create({
    userId: client.id, clientKey: randomUUID(), status: "attached", dateKey, entryId: randomUUID(),
    storageKey: newMealStorageKey(), width: 320, height: 240, bytes: 1234, readyAt: new Date(),
  });
  journal = await report(client, dateKey, [
    entry({ photoId: photo.id, entryId: photo.entryId }),
    entry({ mode: "follow_plan", labelSnapshot: "Bữa trưa", actualTotals: totals, actualFoods: [
      { foodId: order.id, labelSnapshot: "Cá kho", plannedAmountGrams: 120, actualAmountGrams: 110, nutrition: totals },
    ] }),
    entry({ mode: "follow_plan", status: "skipped", labelSnapshot: "Bữa bỏ qua", actualTotals: totals }),
  ]);
  path = "/" + journal.id;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  setPushFetchForTests(null);
  setImageMediaAdapterForTests(null);
  await clearCollections();
});
afterAll(teardownTestDB);

it("yêu cầu bearer và mở riêng từng HLV, cấu hình sai đóng cả admin", async () => {
  expect((await request(app).get(root)).status).toBe(401);
  expect((await withAuth(request(app).get(root), coach.accessToken)).status).toBe(401);
  expect((await client.get()).status).toBe(403);
  const admin = await account("Quản trị", "admin");
  vi.stubEnv("APP_COACH_MEAL_FEED_ENABLED", "");
  expect((await coach.get()).body.code).toBe("APP_COACH_MEAL_FEED_DISABLED");
  expect((await coach.get(path + "/photos/" + photo.id + "/url")).status).toBe(403);
  expect((await coach.post(path + "/read")).status).toBe(403);
  expect((await coach.get(path + "/comments")).status).toBe(403);
  expect((await coach.post(path + "/comments", comment())).status).toBe(403);
  expect(sign).not.toHaveBeenCalled();
  expect((await admin.get(path)).status).toBe(403);
  vi.stubEnv("APP_COACH_MEAL_FEED_ENABLED", "true");
  for (const ids of ["*,abc", coach.id + ",", "foo"]) {
    vi.stubEnv("APP_COACH_MEAL_FEED_TRAINER_IDS", ids);
    expect((await admin.rights()).body.data.mealFeedEnabled).toBe(false);
    expect((await coach.get()).status).toBe(403);
  }
  vi.stubEnv("APP_COACH_MEAL_FEED_TRAINER_IDS", "");
  expect((await admin.rights()).body.data.mealFeedEnabled).toBe(true);
  expect((await coach.rights()).body.data.mealFeedEnabled).toBe(false);
  vi.stubEnv("APP_COACH_MEAL_FEED_TRAINER_IDS", " " + coach.id.toUpperCase() + " ");
  expect((await coach.rights()).body.data).toMatchObject({ checkinEnabled: false, mealFeedEnabled: true });
  expect((await other.get()).status).toBe(403);
  expect((await coach.auth(request(app).get("/api/v1/coach-capabilities"))).body.data).not.toHaveProperty("mealFeedEnabled");
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "false");
  expect((await coach.rights()).body.data.mealFeedEnabled).toBe(false);
  expect((await coach.get()).status).toBe(503);
});

it("chỉ trả bữa đã ăn thuộc báo cáo dinh dưỡng đã gửi, phân trang và lọc trước khi đếm", async () => {
  await report(client, "2026-12-17", [entry()], null);
  await report(client, "2026-12-16", [entry({ status: "skipped" })]);
  await report(client, "2026-12-15");
  const different = await account("Hà");
  await assign(different, other);
  await report(different);
  const first = await coach.get("?limit=1");
  expect(first.headers["cache-control"]).toContain("no-store");
  expect(coachMealFeedResponse.parse(first.body).data).toMatchObject({ total: 2, page: 1, limit: 1 });
  const page2 = coachMealFeedResponse.parse((await coach.get("?limit=1&page=2")).body).data;
  expect(page2.items[0].id).not.toBe(first.body.data.items[0].id);
  const selected = await coach.get("?dateKey=" + dateKey + "&clientId=" + client.id);
  expect(selected.body.data.items).toEqual([{
    id: journal.id, clientId: client.id, clientName: client.name, dateKey, isRead: null,
    submittedAt: journal.nutrition.submittedAt.toISOString(), meals: ["Bún riêu", "Bữa trưa"],
    photos: [{ id: photo.id, name: "Bún riêu", url: "https://media.invalid/photo" }], dailyTotals: totals,
  }]);
  expect((await coach.get("?clientId=" + different.id)).body.data.total).toBe(0);
  expect((await coach.get("/x")).body.code).toBe("INVALID_COACH_MEAL_ID");
  expect((await coach.get(path + "/photos/x/url")).status).toBe(400);
  for (const query of ["dateKey=2026-02-30", "limit=51", "clientId=x", "role=admin"]) {
    expect((await coach.get("?" + query)).status).toBe(400);
  }
  const detail = await coach.get(path);
  const data = coachMealResponse.parse(detail.body).data;
  expect(data).toMatchObject({ id: journal.id, canReadComments: true, dailyTotals: totals });
  expect(data.entries).toHaveLength(2);
  expect(data.target).toBeNull();
  expect(data.entries[0]).toMatchObject({ name: "Bún riêu", photoId: photo.id, description: "Thêm rau", calories: null });
  expect(data.entries[1]).toMatchObject({ calories: totals.calories, recordedAt: expect.stringMatching(/Z$/) });
  expect(data.entries[1].foods).toEqual([{ label: "Cá kho", amountGrams: 110, nutrition: totals }]);
  expect(JSON.stringify([first.body, detail.body])).not.toMatch(/email|phone|note|Ghi chú riêng|Bí mật|Bữa bỏ qua|storageKey|trainerId|@example/i);
});

it("ẩn thông tin liên hệ khách đã điền nhầm vào ô họ tên", async () => {
  for (const name of ["An +84 908 123 456", "an@example.com"]) {
    await User.updateOne({ _id: client.id }, { name });
    expect((await coach.get()).body.data.items[0].clientName).toBe("Khách hàng");
    expect((await coach.get(path)).body.data.clientName).toBe("Khách hàng");
  }
});

it("kiểm lại quyền mọi thao tác khi chuyển HLV, hết buổi, mất vai trò hay xung đột gói", async () => {
  await notice(coach.id);
  const denied = async actor => {
    expect((await actor.get()).body.data.total).toBe(0);
    expect((await actor.get(path)).status).toBe(404);
    expect((await actor.get(path + "/comments")).status).toBe(404);
    expect((await actor.post(path + "/comments", comment())).status).toBe(404);
    expect((await actor.get(path + "/photos/" + photo.id + "/url")).status).toBe(404);
    expect((await actor.post(path + "/read")).status).toBe(404);
  };
  await denied(other);
  const second = await assign(client, other);
  await denied(coach);
  await Order.updateOne({ _id: second.id }, { sessions: 0 });
  await DailyJournal.updateOne({ _id: journal.id }, { trainerIdAtCreation: coach.id });
  await Order.updateOne({ _id: order.id }, { trainerId: other.id });
  await denied(coach);
  expect((await other.get(path)).status).toBe(200);
  await Order.updateOne({ _id: order.id }, { sessions: 0 });
  await denied(other);
  expect(sign).not.toHaveBeenCalled();
  expect(await CoachingComment.countDocuments()).toBe(0);
  expect(await InAppNotification.countDocuments({ readAt: null })).toBe(1);
  await User.updateOne({ _id: other.id }, { role: "user" });
  expect((await other.get()).status).toBe(403);
});

it("chỉ ký đúng ảnh đã gắn trên báo cáo và đúng người dùng, chặn báo cáo nháp", async () => {
  const url = "/photos/" + photo.id + "/url";
  const result = await coach.get(path + url);
  expect(mealPhotoUrlResponse.parse(result.body).data).toEqual({ url: "https://media.invalid/photo", expiresInSeconds: 300 });
  const different = await report(client, "2026-12-17");
  expect((await coach.get("/" + different.id + url)).status).toBe(404);
  expect((await coach.auth(request(app).get("/api/v1/meal-photos/" + photo.id + "/url"))).status).toBe(404);
  await DailyJournal.updateOne({ _id: journal.id }, { "nutrition.entries.0.status": "skipped" });
  expect((await coach.get(path + url)).status).toBe(404);
  await DailyJournal.updateOne({ _id: journal.id }, { "nutrition.submittedAt": null, "nutrition.entries.0.status": "eaten" });
  expect((await coach.get(path + url)).status).toBe(404);
  expect((await coach.post(path + "/comments", comment())).status).toBe(404);
  expect(sign).toHaveBeenCalledTimes(1);
});

it("chỉ đánh dấu thông báo dinh dưỡng đúng người nhận và đúng ngày, lặp an toàn", async () => {
  await notice(other.id);
  await notice(coach.id, "journal_submitted");
  expect((await coach.post(path + "/read")).status).toBe(404);
  await notice(coach.id);
  expect((await coach.get()).body.data.items[0].isRead).toBe(false);
  for (let i = 0; i < 2; i++) {
    expect(coachMealReadResponse.parse((await coach.post(path + "/read")).body).data.isRead).toBe(true);
  }
  expect((await coach.get(path)).body.data.isRead).toBe(true);
  expect(await InAppNotification.countDocuments({ readAt: null })).toBe(2);
});

it("lọc báo cáo chưa xem theo thông báo mới nhất của từng ngày và chỉ của khách đang phụ trách", async () => {
  const older = await report(client, "2026-12-15");
  const stranger = await account("Hà");
  await assign(stranger, other);
  const foreign = await report(stranger);
  const tell = (targetId, readAt = null) => createInAppNotification({
    recipientId: coach.id, type: "nutrition_submitted", actorId: client.id, clientId: client.id, contextDateKey: dateKey,
    targetId, targetType: "daily_journal", dedupeKey: randomUUID(),
  }).then(() => readAt && InAppNotification.updateMany({ targetId, readAt: null }, { readAt }));
  const unread = async (query = "") => coachMealFeedResponse.parse((await coach.get("?unread=1" + query)).body).data;
  expect(await unread()).toMatchObject({ total: 0, unread: 0, items: [] });
  await tell(foreign.id);
  await tell(older.id);
  await notice(coach.id);
  await notice(coach.id);
  expect(await unread()).toMatchObject({ total: 2, unread: 2 });
  expect(await unread("&dateKey=2026-12-15")).toMatchObject({ total: 1, unread: 1, items: [{ id: older.id, isRead: false }] });
  // Khách gửi lại nên còn một thông báo cũ chưa đọc, HLV đã xem bản mới nhất.
  await coach.post(path + "/read");
  expect(await InAppNotification.countDocuments({ targetId: journal.id, readAt: null })).toBe(1);
  expect((await unread()).items.map(item => item.id)).toEqual([older.id]);
  const all = coachMealFeedResponse.parse((await coach.get()).body).data;
  expect(all).toMatchObject({ total: 2, unread: 1, items: [{ id: journal.id, isRead: true }, { id: older.id }] });
  expect((await coach.get("?unread=0")).status).toBe(400);
});

it("danh sách chỉ kèm tối đa ba ảnh đúng khách, đúng bữa đã ăn và vẫn mở được khi kho ảnh lỗi", async () => {
  const picture = (extra = {}) => MealPhoto.create({
    userId: client.id, clientKey: randomUUID(), status: "attached", dateKey: "2026-12-14", entryId: randomUUID(),
    storageKey: newMealStorageKey(), width: 320, height: 240, bytes: 1234, readyAt: new Date(), ...extra,
  });
  const good = await Promise.all(Array.from({ length: 3 }, () => picture()));
  const wrong = [await picture({ userId: other.id }), await picture({ dateKey: "2026-12-11" }),
    await picture({ status: "pending" })];
  const eat = item => entry({ photoId: item.id, entryId: item.entryId });
  await report(client, "2026-12-14", [entry({ status: "skipped", photoId: photo.id }), ...good.map(eat), eat(await picture())]);
  await report(client, "2026-12-13", [...wrong.slice(0, 2).map(eat), entry({ photoId: wrong[2].id })]);
  const day = async key => coachMealFeedResponse.parse((await coach.get("?dateKey=" + key)).body).data.items[0];
  expect((await day("2026-12-14")).photos.map(item => item.id)).toEqual(good.map(item => item.id));
  expect((await day("2026-12-13")).photos).toEqual([]);
  sign.mockRejectedValue(new Error("Kho ảnh bận"));
  try {
    expect(await day("2026-12-14")).toMatchObject({ photos: [], meals: Array(4).fill("Bún riêu") });
  } finally {
    sign.mockImplementation(async () => "https://media.invalid/photo");
  }
  expect((await other.get()).body.data.total).toBe(0);
});

it("trả mục tiêu của thực đơn được giao trong báo cáo ngày", async () => {
  const plan = { protein: 120, carb: 180, fat: 50, calories: 1650 };
  await DailyJournal.updateOne({ _id: journal.id }, { "nutrition.assignment": {
    savedMealPlanId: order.id, lineageKey: randomUUID(), version: 1, titleSnapshot: "Giảm mỡ",
    assignedAt: new Date(), totalsSnapshot: plan,
  } });
  expect(coachMealResponse.parse((await coach.get(path)).body).data.target).toEqual(plan);
});

it("chung luồng ngày, gửi đồng thời chỉ tạo một nhận xét, thông báo và push", async () => {
  await client.auth(request(app).put("/api/v1/push-devices/current"))
    .send({ platform: "ios", expoPushToken: "ExpoPushToken[" + randomUUID() + "]" }).expect(200);
  const body = comment();
  const add = () => coach.post(path + "/comments", body);
  const replies = await Promise.all([add(), add()]);
  expect(replies.map(r => r.status).sort()).toEqual([200, 201]);
  const sent = commentResponse.parse(replies[0].body).data;
  expect(sent).toEqual(replies[1].body.data);
  const replay = await coach.post(path + "/comments", { ...body, requestId: body.requestId.toUpperCase() });
  expect(replay.body.data).toEqual(sent);
  expect((await coach.post(path + "/comments", { ...comment(), body: "https://example.invalid" })).status).toBe(400);
  expect(sent).not.toHaveProperty("editKey");
  expect((await coach.post(path + "/comments", { ...body, body: "Đổi" })).status).toBe(409);
  expect((await coach.post(path + "/comments", { ...body, clientId: other.id })).status).toBe(400);
  expect(await CoachingComment.countDocuments()).toBe(1);
  expect(await InAppNotification.countDocuments({ recipientId: client.id, type: "coaching_comment_created" })).toBe(1);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [push] = JSON.parse(send.mock.calls[0][1].body);
  expect(push.data.route).toBe("/meals?dateKey=" + dateKey);
  expect(push.body).toBe("Bạn có thông báo mới");
  const thread = commentThreadResponse.parse((await coach.get(path + "/comments")).body).data;
  expect(thread.items).toEqual([sent]);
  const own = await client.auth(request(app).get("/api/v1/coaching-comments/daily_journal/" + journal.id));
  expect(own.body.data.items[0]).toMatchObject({ actorRole: "trainer", isMine: false, body: body.body });
  vi.stubEnv("TODAY_COMMENT_WRITES_ENABLED", "false");
  expect((await coach.get(path + "/comments")).body.data.canComment).toBe(false);
  expect(await AuditLog.exists({ actorId: coach.id, targetId: client.id, action: "write_coaching_comment" })).toBeTruthy();
  expect(await AuditLog.exists({ actorId: coach.id, targetId: client.id, action: "read_coaching_comment_thread" })).toBeTruthy();
  expect((await add()).status).toBe(503);
});

it("admin có nhật ký truy cập, chỉ HLV hiệu lực được xem luồng và nhận xét", async () => {
  const admin = await account("Quản trị", "admin");
  expect((await admin.get()).body.data.total).toBe(1);
  expect((await admin.get(path)).body.data.canReadComments).toBe(false);
  expect(await AuditLog.exists({ actorId: admin.id, action: "read_daily_journal", targetId: journal.id })).toBeTruthy();
  expect((await admin.get(path + "/comments")).status).toBe(404);
  expect((await admin.post(path + "/comments", comment())).status).toBe(404);
  vi.stubEnv("DEFAULT_ADMIN_TRAINER_ID", admin.id);
  await Order.updateOne({ _id: order.id }, { trainerId: null });
  expect((await admin.get(path)).body.data.canReadComments).toBe(true);
  expect((await admin.post(path + "/comments", comment())).status).toBe(201);
});

it("quyền HLV từ thuê bao được kiểm lại, không truy cập chính mình trong vai trò HLV", async () => {
  const subscriber = await account("An");
  await TrainerSubscription.create({
    userId: subscriber.id, startDate: new Date(), endDate: new Date(Date.now() + 60_000),
    planTitle: "Tiêu chuẩn", billingCycle: "month", amount: 0,
  });
  await Order.updateOne({ _id: order.id }, { trainerId: subscriber.id });
  await assign(subscriber, subscriber);
  const own = await report(subscriber);
  expect((await subscriber.get()).body.data.total).toBe(1);
  expect((await subscriber.get("/" + own.id)).status).toBe(404);
  expect((await subscriber.get(path)).status).toBe(200);
  await TrainerSubscription.updateOne({ userId: subscriber.id }, { endDate: new Date(0) });
  expect((await subscriber.get(path)).status).toBe(403);
});
