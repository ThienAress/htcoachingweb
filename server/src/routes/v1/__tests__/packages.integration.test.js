import { expect, it } from "vitest";
import { packagesResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import FitnessSubscription from "../../../models/FitnessSubscription.js";
import Order from "../../../models/Order.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const url = "/me/packages";
const day = 86_400_000;
const at = days => new Date(Date.now() + days * day);
const read = async (send = f.send) => data(await send("get", url), packagesResponse);
const plan = (Model, change) => Model.create({
  userId: f.user.id, planCode: "fitness_plus_essential", planTitle: "Nền tảng", billingCycle: "month", amount: 99_000,
  startDate: at(-40), endDate: at(-10), status: "expired", ...change,
});

it("chỉ nhận Bearer, từ chối tham số lạ", async () => {
  await f.checkRoutes([["get", url]]);
});

it("chưa mua gì thì ba danh sách trống, không thấy gói của người khác", async () => {
  const { user } = await createTestUser({ email: "chua-mua@example.com" });
  await f.addFitness();
  expect(await read(await f.signIn(user))).toEqual({ training: [], fitness: [], coach: [] });
  // HLV không thấy gói khách mua trong danh sách của mình.
  expect((await read(await f.signIn(f.trainer))).training).toEqual([]);
});

it("gói tập đủ bốn trạng thái, mới nhất trước, kèm tên HLV và ngày kết thúc", async () => {
  const used = at(-3), stopped = at(-2), done = at(-1);
  await Order.create({ userId: f.user.id, package: "Hết buổi", status: "approved", sessions: 0, totalSessions: 8, sessionsExhaustedAt: used });
  await Order.create({ userId: f.user.id, package: "Đã hủy", status: "cancelled", cancelledAt: stopped });
  await Order.create({ userId: f.user.id, package: "Khép lại", status: "completed", sessions: 2, totalSessions: 8, completedAt: done });
  await Order.create({ userId: f.user.id, package: "Chờ", email: "rieng@example.com", phone: "0900000000", note: "Ghi chú riêng" });
  const { training } = await read();
  expect(training.map(({ name, state, coachName, endAt }) => [name, state, coachName, endAt])).toEqual([
    ["Chờ", "pending", null, null], ["Khép lại", "finished", null, done.toISOString()], ["Đã hủy", "cancelled", null, stopped.toISOString()],
    ["Hết buổi", "finished", null, used.toISOString()], ["PT", "active", f.trainer.name, null],
  ]);
  expect(training.at(-1)).toMatchObject({ id: f.order.id, sessions: 5, totalSessions: 5 });
  expect(training[0]).toMatchObject({ sessions: null, totalSessions: null });
});

it("HT Fitness+ và gói HLV báo đúng hạn, gói quá hạn chưa dọn cũng là hết hạn", async () => {
  const replaced = at(-20), stopped = at(-5), end = at(25);
  await plan(FitnessSubscription, { status: "superseded", supersededAt: replaced });
  await plan(FitnessSubscription, { status: "active", planTitle: "Tăng tốc", planCode: "fitness_plus_smart", endDate: end });
  await plan(TrainerSubscription, { planCode: "standard", planTitle: "Tiêu chuẩn", status: "cancelled", cancelledAt: stopped });
  await plan(TrainerSubscription, { planCode: null, planTitle: "Chuyên nghiệp", billingCycle: "year", status: "active", endDate: at(-1 / 24) });
  const { fitness, coach } = await read();
  expect(fitness).toEqual([
    { id: expect.any(String), name: "Tăng tốc", billingCycle: "month", state: "active", endAt: end.toISOString() },
    { id: expect.any(String), name: "Nền tảng", billingCycle: "month", state: "replaced", endAt: replaced.toISOString() },
  ]);
  expect(coach).toMatchObject([
    { name: "Chuyên nghiệp", billingCycle: "year", state: "expired", maxClients: 20, f1: true },
    { name: "Tiêu chuẩn", state: "cancelled", endAt: stopped.toISOString(), maxClients: 5, f1: false },
  ]);
  expect(JSON.stringify({ fitness, coach })).not.toMatch(/amount|99000|source|purchase/);
});
