import { beforeEach, expect, it, vi } from "vitest";
import { coachPackageResponse, coachPackagesResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import Order from "../../../models/Order.js";
import User from "../../../models/User.js";
import { getMaxClientsByPlan } from "../../../services/trainerPlanCatalog.service.js";
import { customerFixture } from "./customerFixture.js";

const f = customerFixture();
const url = "/coach-packages";
const contact = { name: "Phạm Thu Trang", phone: "0912345678", gym: "Waystation Dân chủ", schedule: "Thứ 2, 4, 6 lúc 18:00", note: "" };
const input = change => ({ ...contact, email: "Thu.Trang@example.com", package: "Nâng Cao(1-1)", sessions: 12, ...change });
let coach, other, asOther;

/** Đúng hợp đồng và chỉ có trường đã khai báo, không lộ mã HLV hay dữ liệu quyền lợi. */
function data(response, schema = coachPackageResponse, status = 200) {
  expect(response.status, response.body.code).toBe(status);
  expect(schema.safeParse(response.body).success).toBe(true);
  expect(/"(_id|__v|trainerId|userId|entitlement\w*|origin\w*)":/.test(JSON.stringify(response.body))).toBe(false);
  return response.body.data;
}
const create = async (change, status = 201) => data(await coach("post", url).send(input(change)), coachPackageResponse, status);
const list = async (send = coach) => data(await send("get", url), coachPackagesResponse);
const read = async id => data(await coach("get", url + "/" + id));
const fill = async (count, trainerId = f.trainer.id) => {
  for (let index = 0; index < count; index += 1) {
    const { user } = await createTestUser({ email: "khach-" + index + "@example.com" });
    await Order.create({ userId: user.id, trainerId, name: "Khách " + index, email: user.email, package: "PT", sessions: 5, totalSessions: 5, status: "approved" });
  }
};

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
  coach = await f.signIn(f.trainer);
  asOther = await f.signIn(other);
});

it("đòi Bearer, quyền HLV và cờ bật, từ chối trường lạ", async () => {
  const routes = [["get", url], ["post", url], ["get", url + "/" + f.order.id], ["put", url + "/" + f.order.id]];
  const body = { post: input(), put: { ...contact, updatedAt: f.order.updatedAt.toISOString() } };
  for (const [method, path] of routes) {
    expect((await f.call(method, path).send(body[method])).status, path).toBe(401);
    expect((await f.cookie(method, path).send(body[method])).status, path).toBe(401);
    expect((await f.send(method, path).send(body[method])).status, path).toBe(403);
  }
  for (const change of [{ status: "approved" }, { trainerId: other.id }, { userId: f.user.id }, { totalSessions: 99 }, { sessions: 0 }, { package: "Khác" }]) {
    expect((await coach("post", url).send(input(change))).body.code, JSON.stringify(change)).toBe("VALIDATION_FAILED");
  }
  expect((await coach("get", url + "?trainerId=" + other.id)).status).toBe(400);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, path] of routes) expect((await coach(method, path).send(body[method])).body.code, path).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await Order.countDocuments()).toBe(1);
});

it("thêm khách mới: tạo tài khoản khách, gói nằm ở mục chờ và chưa mở hồ sơ", async () => {
  const made = await create();
  expect(made).toMatchObject({
    ...contact, email: "thu.trang@example.com", package: "Nâng Cao(1-1)", state: "pending", sessions: 12, totalSessions: 12, client: null, endAt: null,
  });
  const user = await User.findOne({ email: "thu.trang@example.com" });
  expect(user).toMatchObject({ role: "user", name: contact.name });
  const order = await Order.findById(made.id);
  expect(order).toMatchObject({ status: "pending", trainerId: f.trainer._id, userId: user._id });
  expect(order.approvedAt).toBeUndefined();
  expect((await list()).map(({ id, state }) => [id, state])).toEqual([[made.id, "pending"], [f.order.id, "active"]]);
  expect(JSON.stringify(await list())).not.toContain("@");
  expect((await coach("get", "/coach-clients/" + user.id + "?days=30&dateKey=2026-12-24")).status).toBe(404);
});

it("email đã có tài khoản thì dùng tài khoản đó và trả lời giống hệt khách mới", async () => {
  const { user } = await createTestUser({ email: "da-co@example.com", name: "Tên Thật", role: "user" });
  const made = await create({ email: "DA-CO@example.com" });
  expect((await Order.findById(made.id)).userId).toEqual(user._id);
  expect(Object.keys(made).sort()).toEqual(Object.keys(await create()).sort());
  expect(JSON.stringify(made)).not.toContain("Tên Thật");
  expect((await User.findById(user.id)).name).toBe("Tên Thật");
});

it("gửi lại đúng nội dung thì nhận lại gói cũ, đổi nội dung thì là gói mới", async () => {
  const made = await create();
  expect(await create({}, 200)).toEqual(made);
  const both = await Promise.all([1, 2].map(() => coach("post", url).send(input({ email: "cung-luc@example.com" }))));
  expect(both.map(({ status }) => status).sort()).toEqual([200, 201]);
  expect(both[0].body.data.id).toBe(both[1].body.data.id);
  expect((await create({ sessions: 24 })).id).not.toBe(made.id);
  await Order.updateOne({ _id: made.id }, { status: "approved" });
  expect((await create()).id).not.toBe(made.id);
});

it("chỉ thấy và sửa gói của mình. Gói của người khác và mã không có trả cùng một lỗi", async () => {
  const { id, updatedAt } = await read(f.order.id);
  expect(await list(asOther)).toEqual([]);
  for (const path of [url + "/" + id, url + "/" + "a".repeat(24)]) {
    for (const response of [await asOther("get", path), await asOther("put", path).send({ ...contact, updatedAt })]) {
      expect(response).toMatchObject({ status: 404, body: { code: "COACH_PACKAGE_NOT_FOUND" } });
    }
  }
  expect((await Order.findById(id)).name).toBe(f.user.name);
});

it("quản trị viên chỉ thấy gói được giao cho mình, và gói chưa có HLV khi là HLV chính", async () => {
  const { user: admin } = await createTestUser({ email: "admin@example.com", role: "admin" });
  const asAdmin = await f.signIn(admin);
  expect(await list(asAdmin)).toEqual([]);
  expect((await asAdmin("get", url + "/" + f.order.id)).status).toBe(404);
  await Order.updateOne({ _id: f.order.id }, { $unset: { trainerId: 1 } });
  expect(await list(asAdmin)).toEqual([]);
  expect((await asAdmin("post", url).send(input()))).toMatchObject({ status: 409 });
  vi.stubEnv("DEFAULT_ADMIN_TRAINER_ID", admin.id);
  expect((await list(asAdmin)).map(({ id }) => id)).toEqual([f.order.id]);
  data(await asAdmin("post", url).send(input()), coachPackageResponse, 201);
});

it("đủ khách theo gói HLV thì báo rõ con số, khách đang phụ trách vẫn thêm gói mới được", async () => {
  const max = getMaxClientsByPlan("free");
  await fill(max - 1);
  const full = await coach("post", url).send(input());
  expect(full).toMatchObject({ status: 409, body: { code: "TRAINER_CAPACITY_EXCEEDED", message: expect.stringContaining("tối đa " + max + " khách") } });
  expect(await User.exists({ email: "thu.trang@example.com" })).toBeNull();
  await create({ email: f.user.email });
});

it("gói đang chờ sửa được mọi ô, kể cả tăng số buổi", async () => {
  const made = await create();
  const next = data(await coach("put", url + "/" + made.id).send(input({ sessions: 36, package: "Vip(Online)", note: "Gọi trước", updatedAt: made.updatedAt })));
  expect(next).toMatchObject({ sessions: 36, totalSessions: 36, package: "Vip(Online)", note: "Gọi trước", state: "pending" });
  // Bản cũ thì báo lệch, riêng gửi trùng nội dung vừa lưu thì nhận lại bản đã lưu.
  expect(await coach("put", url + "/" + made.id).send(input({ sessions: 8, updatedAt: made.updatedAt })))
    .toMatchObject({ status: 409, body: { code: "ORDER_STATE_CONFLICT" } });
  expect(data(await coach("put", url + "/" + made.id)
    .send(input({ sessions: 36, package: "Vip(Online)", note: "Gọi trước", updatedAt: made.updatedAt })))).toEqual(next);
});

it("đổi email của gói đang chờ thì gắn sang đúng tài khoản mới, không tính trùng giới hạn khách", async () => {
  await fill(getMaxClientsByPlan("free") - 2);
  const made = await create();
  const { user } = await createTestUser({ email: "dung@example.com" });
  data(await coach("put", url + "/" + made.id).send(input({ email: "dung@example.com", updatedAt: made.updatedAt })));
  expect(await Order.findById(made.id)).toMatchObject({ email: "dung@example.com", userId: user._id });
});

it("gói đang tập chỉ sửa phần liên hệ, giữ nguyên gói, số buổi và trạng thái", async () => {
  const before = await read(f.order.id);
  expect(before).toMatchObject({ state: "active", client: { id: f.user.id }, sessions: 5 });
  const locked = await coach("put", url + "/" + f.order.id).send(input({ updatedAt: before.updatedAt }));
  expect(locked).toMatchObject({ status: 409, body: { code: "ORDER_STATE_CONFLICT" } });
  const after = data(await coach("put", url + "/" + f.order.id).send({ ...contact, updatedAt: before.updatedAt }));
  expect(after).toMatchObject({ ...contact, email: before.email, package: "PT", sessions: 5, totalSessions: 5, state: "active" });
  for (const status of ["completed", "cancelled"]) {
    await Order.updateOne({ _id: f.order.id }, { status });
    const { updatedAt } = await read(f.order.id);
    expect(await coach("put", url + "/" + f.order.id).send({ ...contact, name: "Khác", updatedAt }))
      .toMatchObject({ status: 409, body: { code: "ORDER_NOT_EDITABLE" } });
  }
});

it("gói hết buổi hoặc đã hủy nằm sau gói đang tập, có ngày kết thúc và không mở hồ sơ", async () => {
  const day = new Date("2026-12-02T03:00:00.000Z");
  await Order.updateOne({ _id: f.order.id }, { sessions: 0, sessionsExhaustedAt: day });
  const made = await create();
  expect(await list()).toMatchObject([{ id: made.id }, { id: f.order.id, state: "finished", endAt: day.toISOString() }]);
  expect((await read(f.order.id)).client).toBeNull();
});
