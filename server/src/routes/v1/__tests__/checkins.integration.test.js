import { randomUUID } from "node:crypto";
import * as contracts from "@htcoaching/contracts";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth,
} from "../../../__tests__/setup.js";
import Checkin from "../../../models/Checkin.js";
import DailyJournal from "../../../models/DailyJournal.js";
import NotificationPreference from "../../../models/NotificationPreference.js";
import Order from "../../../models/Order.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import User from "../../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../../observability/metrics.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import { sendCheckinMail } from "../../../utils/sendMail.js";
import webRoutes from "../../checkin.routes.js";
import { v1Router, v1ErrorHandler } from "../index.js";
import { data } from "./customerFixture.js";

vi.mock("../../../utils/sendMail.js", () => ({ sendCheckinMail: vi.fn() }));

const app = createTestApp();
app.set("trust proxy", 1);
app.use("/api/check-ins", webRoutes);
app.use("/api/v1", v1Router, v1ErrorHandler);
let testNumber = 0;
const call = (method, path) => request(app)[method]("/api/v1" + path)
  .set("X-Forwarded-For", "192.0.2." + testNumber);
const actor = async role => {
  const { user, accessToken } = await createTestUser({ role, email: randomUUID() + "@example.com" });
  const session = await createAppSession(user, { clientType: "android" });
  return {
    user, id: user.id,
    mobile: (method, path) => call(method, path).set("Authorization", "Bearer " + session.data.accessToken),
    web: (method, path = "") => withAuth(request(app)[method]("/api/check-ins" + path), accessToken),
    cookie: (method, path) => withAuth(call(method, path), accessToken),
  };
};

let trainer, client, order;
const newOrder = (opts = {}) => Order.create({
  trainerId: trainer.id, userId: client.id, name: "An [PT]", email: client.user.email,
  package: "Cá nhân", sessions: 2, totalSessions: 2, status: "approved", ...opts,
});
const command = () => ({
  orderId: order.id, clientRequestId: randomUUID(), muscle: "Chân, Vai", note: "Tập nhẹ",
  time: "2026-11-15T02:00:00.000Z",
});
const history = "/check-ins";
const options = "/orders/checkin-options";
const rights = async who => data(await who.mobile("get", "/coach-capabilities"), contracts.coachCapabilitiesResponse);

beforeAll(setupTestDB);
beforeEach(async () => {
  resetMetricsForTests();
  testNumber++;
  vi.stubEnv("APP_CHECKIN_ENABLED", "true");
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", "*");
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "true");
  trainer = await actor("trainer");
  client = await actor("user");
  order = await newOrder();
  await Checkin.init();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

it("giữ nguyên phản hồi tạo, lọc, sửa và xóa của web với cookie và CSRF", async () => {
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  const payload = command();
  const created = await trainer.web("post").send(payload);
  expect(created.status).toBe(200);
  expect(created.body).toMatchObject({
    success: true, message: "Check-in thành công", data: { ...payload, remainingSessions: 1 },
  });
  const id = "/" + created.body.data._id;
  expect((await trainer.web("post").send(payload)).body).toMatchObject({ idempotentReplay: true });
  expect((await trainer.web("get", "?search=[pt]&page=1&limit=5")).body).toMatchObject({
    data: [created.body.data], pagination: { page: 1, limit: 5, total: 1, totalPages: 1 },
  });
  expect((await trainer.web("put", id).send({ muscle: "Lưng" })).body.data.muscle).toBe("Lưng");
  expect((await trainer.web("delete", id)).status).toBe(403);
  const admin = await actor("admin");
  expect((await admin.web("delete", id)).body).toEqual({ success: true, message: "Đã xóa và hoàn lại buổi tập" });
  expect((await admin.web("delete", id)).status).toBe(404);
  expect((await Order.findById(order.id)).sessions).toBe(2);
});

it("đòi Bearer cho cả sáu route, từ chối khách và chặn HLV ngoài danh sách trước khi ghi", async () => {
  const routes = [
    ["get", "/coach-capabilities"], ["get", options], ["get", history], ["post", history],
    ["put", history + "/" + order.id], ["delete", history + "/" + order.id],
  ];
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", client.id);
  for (const [method, path] of routes) {
    expect((await call(method, path)).status).toBe(401);
    expect((await trainer.cookie(method, path)).status).toBe(401);
    if (path === "/coach-capabilities") continue;
    expect((await client.mobile(method, path)).status).toBe(403);
    const disabled = await trainer.mobile(method, path);
    expect(disabled.status).toBe(403);
    expect(disabled.body).toMatchObject({ code: "APP_CHECKIN_DISABLED", message: expect.stringContaining("web") });
  }
  expect(await rights(client)).toEqual({ coachMode: false, checkinEnabled: false, canDelete: false, customerMode: true });
  expect(await rights(trainer)).toEqual({ coachMode: true, checkinEnabled: false, canDelete: false, customerMode: false });
  const admin = await actor("admin");
  expect(await rights(admin)).toEqual({ coachMode: true, checkinEnabled: true, canDelete: true, customerMode: false });
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  expect((await admin.mobile("get", history)).body.code).toBe("APP_CHECKIN_DISABLED");
  expect((await rights(admin)).checkinEnabled).toBe(false);
});

it("mặc định tắt, cờ không hợp lệ đóng cả quyền đã bật và không vượt qua hạ quyền admin", async () => {
  const admin = await actor("admin");
  vi.stubEnv("APP_CHECKIN_ENABLED", undefined);
  expect((await rights(admin)).checkinEnabled).toBe(false);
  vi.stubEnv("APP_CHECKIN_ENABLED", "true");
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", undefined);
  expect((await rights(trainer)).checkinEnabled).toBe(false);
  expect((await rights(admin)).checkinEnabled).toBe(true);
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", trainer.id + ",*");
  expect((await rights(trainer)).checkinEnabled).toBe(false);
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", "*");
  const saved = await trainer.mobile("post", history).send(command());
  await User.updateOne({ _id: admin.id }, { role: "trainer" });
  expect((await rights(admin)).canDelete).toBe(false);
  expect((await admin.mobile("delete", history + "/" + saved.body.data.checkin.id)).status).toBe(403);
});

it.each(["web", "app"])("xóa qua %s chỉ ghi một lần các ID và kênh sau khi hoàn buổi", async platform => {
  const admin = await actor("admin");
  const saved = await trainer.mobile("post", history).send(command());
  const checkinId = saved.body.data.checkin.id;
  const log = vi.spyOn(safeLog, "security").mockImplementation(() => {});
  const remove = () => platform === "web"
    ? admin.web("delete", "/" + checkinId)
    : admin.mobile("delete", history + "/" + checkinId);
  expect((await remove()).status).toBe(200);
  expect((await Order.findById(order.id)).sessions).toBe(2);
  expect(getMetricsSnapshot().counters["checkin.deleted"]).toBe(1);
  expect((await remove()).status).toBe(404);
  expect(log.mock.calls).toEqual([
    ["checkin.deleted", { actorId: admin.id, checkinId, orderId: order.id, platform }],
  ]);
  expect(getMetricsSnapshot().counters["checkin.deleted"]).toBe(1);
});

it("không xóa trên app nếu số buổi không thể hoàn về gói gốc", async () => {
  const admin = await actor("admin");
  const saved = await trainer.mobile("post", history).send(command());
  await Order.updateOne({ _id: order.id }, { sessions: 2 });
  const log = vi.spyOn(safeLog, "security").mockImplementation(() => {});
  const result = await admin.mobile("delete", history + "/" + saved.body.data.checkin.id);
  expect(result.status).toBe(409);
  expect(result.body.code).toBe("CHECKIN_REFUND_UNAVAILABLE");
  expect(log).not.toHaveBeenCalled();
  expect(getMetricsSnapshot().counters["checkin.deleted"]).toBe(0);
  expect(await Checkin.countDocuments()).toBe(1);
  expect((await Order.findById(order.id)).sessions).toBe(2);
});

it("đọc lại vai trò và quyền HLV qua đăng ký trên từng lần gọi", async () => {
  vi.stubEnv("APP_CHECKIN_TRAINER_IDS", " " + trainer.id.toUpperCase() + ", " + client.id);
  expect((await rights(trainer)).checkinEnabled).toBe(true);
  await User.updateOne({ _id: trainer.id }, { role: "user" });
  expect((await trainer.mobile("post", history).send(command())).status).toBe(403);
  expect((await rights(trainer)).coachMode).toBe(false);
  await TrainerSubscription.create({
    userId: client.id, startDate: new Date(), endDate: new Date(Date.now() + 60_000),
    planTitle: "Tiêu chuẩn", billingCycle: "month", amount: 0,
  });
  expect(await rights(client)).toEqual({ coachMode: true, checkinEnabled: true, canDelete: false, customerMode: true });
  await Order.updateOne({ _id: order.id }, { trainerId: client.id });
  expect((await client.mobile("post", history).send(command())).status).toBe(201);
  await TrainerSubscription.updateOne({ userId: client.id }, { endDate: new Date(0) });
  expect((await client.mobile("get", history)).status).toBe(403);
});

it("bộ chọn lọc theo phân công kể cả admin chính, chỉ tên, gói và số buổi", async () => {
  await Order.updateOne({ _id: order.id }, { phone: "0901234567" });
  const admin = await actor("admin");
  vi.stubEnv("DEFAULT_ADMIN_TRAINER_ID", admin.id);
  const own = await newOrder({ trainerId: admin.id });
  const legacy = await newOrder({ trainerId: null });
  await newOrder({ sessions: 0 });
  await newOrder({ status: "pending" });
  const list = async (who, suffix) => data(await who.mobile("get", options + suffix), contracts.checkinOptionsResponse);
  expect(await list(trainer, "?search=[Pt]")).toEqual([{ id: order.id, name: "An [PT]", package: "Cá nhân", sessions: 2 }]);
  expect(await list(trainer, "?search=" + encodeURIComponent(client.user.email))).toHaveLength(1);
  expect(await list(trainer, "?search=.*")).toHaveLength(0);
  expect((await list(admin, "")).map(row => row.id).sort()).toEqual([own.id, legacy.id].sort());
  expect(await list(admin, "?limit=1")).toHaveLength(1);
});

it("HLV chỉ đọc và sửa buổi thuộc gói hiện tại, kể cả khi gửi lại sau chuyển HLV", async () => {
  const other = await actor("trainer");
  const admin = await actor("admin");
  const first = command();
  const saved = data(await trainer.mobile("post", history).send(first), contracts.checkinCreateResponse, 201);
  const path = history + "/" + saved.checkin.id;
  expect(saved.idempotentReplay).toBe(false);
  expect((await other.mobile("post", history).send(first)).status).toBe(403);
  expect((await other.mobile("post", history).send(command())).status).toBe(403);
  expect((await other.mobile("put", path).send({ note: "Khác" })).status).toBe(403);
  expect((await trainer.mobile("delete", path)).status).toBe(403);
  const updated = await trainer.mobile("put", path).send({ muscle: "Vai", note: "" });
  expect(data(updated, contracts.checkinUpdateResponse)).toMatchObject({ muscle: "Vai", note: "", remainingSessions: 1 });
  await Order.updateOne({ _id: order.id }, { trainerId: other.id });
  expect((await trainer.mobile("post", history).send(first)).status).toBe(403);
  expect((await trainer.mobile("get", history)).body.data.items).toEqual([]);
  expect((await admin.mobile("put", path).send({ note: "Mới" })).status).toBe(200);
  const second = await newOrder({ name: "Bình" });
  await trainer.mobile("post", history).send({ ...first, orderId: second.id, time: "2026-10-04T10:00:00Z" });
  const list = async query => data(await admin.mobile("get", history + query), contracts.checkinHistoryResponse);
  expect((await list("?page=2&limit=1")).pagination).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
  expect((await list("?month=11&year=2026&search=[pt]")).items).toEqual([expect.objectContaining({ note: "Mới" })]);
  expect((await other.mobile("get", history)).body.data.items).toHaveLength(1);
});

it("cảnh báo buổi thứ hai theo ngày Việt Nam chỉ trong gói được chọn", async () => {
  const other = await newOrder({ package: "Gói khác" });
  const time = new Date().toISOString();
  const created = await trainer.mobile("post", history).send({ ...command(), time });
  expect(created.status).toBe(201);
  const rows = data(await trainer.mobile("get", options), contracts.checkinOptionsResponse);
  expect(rows.find(item => item.id === order.id)?.checkedInTodayAt).toBe(time);
  expect(rows.find(item => item.id === other.id)?.checkedInTodayAt).toBeUndefined();
  const amended = await trainer.mobile("put", history + "/" + created.body.data.checkin.id)
    .send({ time: "2020-12-25T10:15:00.000Z" });
  expect(amended.status).toBe(200);
  const next = data(await trainer.mobile("get", options), contracts.checkinOptionsResponse);
  expect(next.every(item => !item.checkedInTodayAt)).toBe(true);
});

it("chặn đầu vào sai, gói chưa duyệt, đã hết buổi và trường nội bộ", async () => {
  for (const patch of [{ clientRequestId: undefined }, { clientRequestId: "abc" }, { note: 3 }, { role: "admin" }]) {
    expect((await trainer.mobile("post", history).send({ ...command(), ...patch })).status).toBe(400);
  }
  expect((await trainer.mobile("get", options + "?trainerId=" + trainer.id)).status).toBe(400);
  expect((await trainer.mobile("get", history + "?month=1")).status).toBe(400);
  expect((await trainer.mobile("put", history + "/abc").send({ note: "" })).status).toBe(400);
  for (const patch of [{ status: "pending" }, { status: "approved", sessions: 0 }]) {
    await Order.updateOne({ _id: order.id }, patch);
    const invalid = await trainer.mobile("post", history).send(command());
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe("CHECKIN_ORDER_UNAVAILABLE");
  }
  expect(await Checkin.countDocuments()).toBe(0);
});

it("web và app cùng gửi, một lần trừ, một email, thử lại trả bản ghi ban đầu", async () => {
  await NotificationPreference.create({ recipientId: client.id, checkinEmail: true });
  const payload = command();
  const [first, second] = await Promise.all([
    trainer.web("post").send(payload), trainer.mobile("post", history).send(payload),
  ]);
  expect(first.status).toBe(200);
  expect([200, 201]).toContain(second.status);
  expect(first.body.idempotentReplay === true).toBe(!second.body.data.idempotentReplay);
  const replay = data(await trainer.mobile("post", history).send({ ...payload, note: "Gửi lại" }), contracts.checkinCreateResponse);
  expect(replay).toMatchObject({ idempotentReplay: true, checkin: { id: first.body.data._id, note: payload.note } });
  expect(await Checkin.countDocuments()).toBe(1);
  expect((await Order.findById(order.id)).sessions).toBe(1);
  expect(sendCheckinMail).toHaveBeenCalledTimes(1);
});

it("hai yêu cầu khác nhau cùng dùng buổi cuối, hai lần xóa chỉ hoàn một buổi, cập nhật thời hạn lưu", async () => {
  const admin = await actor("admin");
  await Order.updateOne({ _id: order.id }, { sessions: 1 });
  const journal = await DailyJournal.create({ clientId: client.id, trainerIdAtCreation: trainer.id, dateKey: "2026-11-15" });
  const results = await Promise.all([trainer, admin].map(who => who.mobile("post", history).send(command())));
  expect(results.map(row => row.status).sort()).toEqual([201, 400]);
  const saved = results.find(row => row.status === 201).body.data.checkin;
  expect(saved.remainingSessions).toBe(0);
  expect((await Order.findById(order.id)).sessionsExhaustedAt).toBeInstanceOf(Date);
  expect((await DailyJournal.findById(journal.id)).retentionExpiresAt).toBeInstanceOf(Date);
  expect(sendCheckinMail).not.toHaveBeenCalled();
  const remove = () => admin.mobile("delete", history + "/" + saved.id);
  const removed = await Promise.all([remove(), remove()]);
  expect(removed.map(row => row.status).sort()).toEqual([200, 404]);
  expect(data(removed.find(row => row.status === 200), contracts.checkinDeleteResponse)).toEqual({ refundedSessions: 1 });
  expect((await Order.findById(order.id)).sessions).toBe(1);
  expect((await Order.findById(order.id)).sessionsExhaustedAt).toBeNull();
  expect((await DailyJournal.findById(journal.id)).retentionExpiresAt).toBeNull();
});
