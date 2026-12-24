import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../utils/sendMail.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  sendContractMail: vi.fn().mockResolvedValue(undefined),
}));

import {
  clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth,
} from "../../__tests__/setup.js";
import AuditLog from "../../models/AuditLog.js";
import Order from "../../models/Order.js";
import User from "../../models/User.js";
import orderRoutes from "../../routes/order.routes.js";

let app;
let admin;
let coach;
let wrong;
let right;

const details = {
  name: "Khách A", phone: "0912345678", package: "Nâng Cao(1-1)", sessions: 12,
  gym: "Home gym", schedule: "Thứ 2 lúc 18:00", note: "",
};
const pending = (change = {}) => Order.create({
  ...details, email: wrong.user.email, userId: wrong.user._id, trainerId: coach.user._id, totalSessions: 12, ...change,
});
const edit = (actor, order, body) =>
  withAuth(request(app).put(`/api/orders/${order._id}`), actor.accessToken).send(body);
const approve = (order) =>
  withAuth(request(app).post(`/api/orders/${order._id}/approve`), admin.accessToken);

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/orders", orderRoutes);
  await Order.init();
});
beforeEach(async () => {
  admin = await createTestUser({ email: "admin@example.com", role: "admin" });
  coach = await createTestUser({ email: "coach@example.com", role: "trainer" });
  wrong = await createTestUser({ email: "go-nham@example.com" });
  right = await createTestUser({ email: "dung@example.com" });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("sửa đơn đang chờ trên web", () => {
  it.each(["HLV", "quản trị viên"])("%s đổi email thì đơn chuyển sang đúng tài khoản trước khi duyệt", async (who) => {
    const order = await pending();
    const saved = await edit(who === "HLV" ? coach : admin, order, { ...details, email: "DUNG@example.com" });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ email: "dung@example.com", userId: String(right.user._id) });

    const approved = await approve(order);
    expect(approved.status).toBe(200);
    expect(await Order.findById(order._id)).toMatchObject({ status: "approved", userId: right.user._id });
  });

  it("email chưa có tài khoản thì tạo tài khoản khách như khi tạo đơn mới", async () => {
    const order = await pending();
    expect((await edit(coach, order, { name: "Khách Mới", email: "moi@example.com" })).status).toBe(200);
    const created = await User.findOne({ email: "moi@example.com" });
    expect(created).toMatchObject({ name: "Khách Mới", role: "user" });
    expect(await Order.findById(order._id)).toMatchObject({ userId: created._id });
  });

  it("quản trị viên vừa đổi email vừa duyệt trong một lần thì gói vào đúng người", async () => {
    const order = await pending();
    expect((await edit(admin, order, { email: "dung@example.com", status: "approved" })).status).toBe(200);
    expect(await Order.findById(order._id)).toMatchObject({ status: "approved", userId: right.user._id });
  });

  it("đơn chưa có HLV: vừa đổi email vừa giao HLV thì gắn khách mới và ghi nhật ký", async () => {
    const order = await pending({ trainerId: null });
    const saved = await edit(admin, order, { email: "dung@example.com", trainerId: coach.user._id });
    expect(saved.status).toBe(200);
    expect(await Order.findById(order._id)).toMatchObject({ userId: right.user._id, trainerId: coach.user._id });
    expect(await AuditLog.countDocuments({ action: "assign_order_trainer", targetId: order._id })).toBe(1);
  });

  it("đơn từng bị đổi email mà còn gắn tài khoản cũ thì lưu lại là được sửa", async () => {
    const order = await pending({ email: "dung@example.com" });
    expect((await edit(coach, order, { ...details, email: "dung@example.com" })).status).toBe(200);
    expect(await Order.findById(order._id)).toMatchObject({ userId: right.user._id });
  });

  it("HLV đã đủ khách: thay khách của chính đơn thì được, thêm khách ngoài giới hạn thì giữ nguyên đơn", async () => {
    const order = await pending();
    const active = await Promise.all([1, 2].map(async (index) => {
      const { user } = await createTestUser({ email: `khach-${index}@example.com` });
      return pending({ email: user.email, userId: user._id, status: "approved" });
    }));
    expect((await edit(coach, order, { email: "dung@example.com" })).status).toBe(200);

    // Đơn thứ hai của khách đang tập: đổi sang người mới là thêm khách thứ tư.
    const extra = await pending({ email: active[0].email, userId: active[0].userId });
    const refused = await edit(coach, extra, { email: "nguoi-thu-tu@example.com" });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe("TRAINER_CAPACITY_EXCEEDED");
    expect(await Order.findById(extra._id)).toMatchObject({ email: active[0].email, userId: active[0].userId });
    expect(await User.exists({ email: "nguoi-thu-tu@example.com" })).toBeNull();
  });

  it("đơn vừa đổi ở nơi khác thì báo tải lại và không để lại tài khoản khách mới", async () => {
    const order = await pending();
    vi.spyOn(Order, "findOneAndUpdate").mockResolvedValueOnce(null);
    const refused = await edit(coach, order, { email: "moi@example.com" });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("ORDER_STATE_CONFLICT");
    expect(await User.exists({ email: "moi@example.com" })).toBeNull();
    expect(await Order.findById(order._id)).toMatchObject({ email: wrong.user.email, userId: wrong.user._id });
  });

  it("đơn đã duyệt đổi email thì không chuyển gói sang người khác", async () => {
    const order = await pending({ status: "approved", sessions: 5 });
    expect((await edit(admin, order, { email: "dung@example.com" })).status).toBe(200);
    expect(await Order.findById(order._id)).toMatchObject({ email: "dung@example.com", userId: wrong.user._id, sessions: 5 });
  });

  it.each([["tăng", 24], ["giảm", 8]])("%s số buổi khi đơn còn chờ thì tổng số buổi đổi theo", async (_, sessions) => {
    const order = await pending();
    const saved = await edit(coach, order, { ...details, email: wrong.user.email, sessions });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ sessions, totalSessions: sessions });
  });

  it("đơn đã duyệt vẫn không cho số buổi còn lại vượt tổng số buổi", async () => {
    const order = await pending({ status: "approved", sessions: 5 });
    const refused = await edit(admin, order, { sessions: 13 });
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("INVALID_ORDER_SESSION_BALANCE");
    expect(await Order.findById(order._id)).toMatchObject({ sessions: 5, totalSessions: 12 });
  });
});
