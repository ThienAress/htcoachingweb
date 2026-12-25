import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../utils/sendMail.js", () => ({
  sendCheckinMail: vi.fn(),
  sendMail: vi.fn().mockResolvedValue(undefined),
  sendContractMail: vi.fn().mockResolvedValue(undefined),
}));

import {
  clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth,
} from "../../__tests__/setup.js";
import Checkin from "../../models/Checkin.js";
import Order from "../../models/Order.js";
import checkinRoutes from "../../routes/checkin.routes.js";
import orderRoutes from "../../routes/order.routes.js";

let app;
let admin;
let coach;
let wrong;

const details = {
  name: "Khách A", phone: "0912345678", package: "Nâng Cao(1-1)", sessions: 12,
  gym: "Home gym", schedule: "Thứ 2 lúc 18:00", note: "",
};
const pending = (change = {}) => Order.create({
  ...details, email: wrong.user.email, userId: wrong.user._id, trainerId: coach.user._id, totalSessions: 12, ...change,
});
const edit = (actor, order, body) =>
  withAuth(request(app).put(`/api/orders/${order._id}`), actor.accessToken).send(body);

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/orders", orderRoutes);
  app.use("/api/check-ins", checkinRoutes);
  await Promise.all([Order.init(), Checkin.init()]);
});
beforeEach(async () => {
  admin = await createTestUser({ email: "admin@example.com", role: "admin" });
  coach = await createTestUser({ email: "coach@example.com", role: "trainer" });
  wrong = await createTestUser({ email: "go-nham@example.com" });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

const create = body => withAuth(request(app).post("/api/orders"), coach.accessToken).send(body);
const check = body => withAuth(request(app).post("/api/check-ins"), coach.accessToken).send(body);
const cancel = id => withAuth(request(app).delete("/api/check-ins/" + id), admin.accessToken);
const current = () => pending({ status: "approved" });
const lesson = order => ({
  orderId: order.id, clientRequestId: randomUUID(), muscle: "Chân",
  time: "2026-11-15T02:00:00.000Z", note: "Nhẹ",
});
const info = async order => ({
  left: (await Order.findById(order.id)).sessions,
  rows: await Checkin.countDocuments({orderId: order.id}),
});

it("sửa ghi chú trên form mở từ trước không trả lại buổi khách vừa check-in", async () => {
  const order = await current();
  const { sessions: opened, ...form } = { ...details, email: order.email, trainerId: coach.user.id };
  const saved = await check(lesson(order));
  expect(saved.status).toBe(200);
  // Đổi số buổi theo con số cũ thì phải tải lại; không đổi số buổi thì web không gửi con số đó.
  const stale = await edit(admin, order, { ...form, sessions: 10, expectedSessions: opened });
  expect([stale.status, stale.body.code]).toEqual([409, "ORDER_STATE_CONFLICT"]);
  expect((await edit(admin, order, { ...form, note: "Hẹn lại" })).status).toBe(200);
  expect((await info(order)).left).toBe(11);
  expect((await edit(admin, order, { sessions: 10, expectedSessions: 11 })).status).toBe(200);
  expect((await info(order)).left).toBe(10);
});

it("xóa check-in của gói cũ chưa ghi tổng số buổi vẫn trả lại buổi", async () => {
  const order = await current();
  await Order.updateOne({ _id:order.id }, { $unset: { totalSessions:1 } });
  const saved = await check(lesson(order));
  expect(saved.status).toBe(200);
  const result = await cancel(saved.body.data._id);
  expect([result.status, result.body]).toEqual([200, { success: true, message: "Đã xóa và hoàn lại buổi tập" }]);
  expect(await info(order)).toEqual({ left: 12, rows: 0 });
});

it("gửi lại đúng đơn đang chờ thì nhận đơn cũ, đổi nội dung thì là đơn mới", async () => {
  const body = {...details, email: wrong.user.email, trainerId:null};
  const first = await create(body);
  expect(first.status).toBe(200);
  const second = await create({ ...body, name: body.name + " " });
  expect([second.status, second.body.data._id]).toEqual([200, first.body.data._id]);
  const pending = await Order.countDocuments({userId:wrong.user.id, status:"pending"});
  expect(pending).toBe(1);
  const other = await create({ ...body, schedule: "Thứ 3 lúc 18:00" });
  expect(other.body.data._id).not.toBe(first.body.data._id);
});

it("xóa check-in khi gói đang đủ số buổi thì nói rõ là không cộng thêm", async () => {
  const order = await current();
  const saved = await check(lesson(order));
  await Order.updateOne({ _id: order.id }, { $set: { sessions: 12 } });
  const result = await cancel(saved.body.data._id);
  expect([result.status, result.body.refunded, result.body.message])
    .toEqual([200, false, "Đã xóa check-in. Gói đang đủ số buổi nên không cộng thêm."]);
  expect(await info(order)).toEqual({ left: 12, rows: 0 });
});

it("để trống số điện thoại vẫn tạo được đơn", async () => {
  const response = await create({...details, email: wrong.user.email, trainerId:null, phone:""});
  expect(response.status).toBe(200);
});

it("check-in sáng sớm mùng 1 giờ Việt Nam thuộc đúng tháng đó", async () => {
  const order = await current();
  const response = await check({...lesson(order),time:"2026-11-01T06:00:00.000+07:00"});
  expect(response.status).toBe(200);
  const total = async month => {
    const result = await withAuth(request(app).get("/api/check-ins?year=2026&month="+month),coach.accessToken);
    expect(result.status).toBe(200);
    return result.body.pagination.total;
  };
  const counts = {october:await total(10), november:await total(11)};
  expect(counts).toEqual({october:0,november:1});
});
