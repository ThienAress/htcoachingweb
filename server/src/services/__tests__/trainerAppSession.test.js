import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { clearCollections, setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import AuthSession from "../../models/AuthSession.js";
import TrainerSubscription from "../../models/TrainerSubscription.js";
import User from "../../models/User.js";
import { createAppSession, refreshAppSession } from "../authSessionApp.service.js";

const day = 86400000;
const start = Math.floor(Date.now() / 1000) * 1000;
const at = days => vi.setSystemTime(start + days * day);
const session = data => AuthSession.findById(jwt.decode(data.accessToken).sid).lean();
let user;
const login = async () => (await createAppSession(user, { clientType: "android" })).data;
const grant = (until = 120) => TrainerSubscription.create({
  userId: user.id, planTitle: "Tiêu chuẩn", billingCycle: "month", amount: 0,
  startDate: new Date(start - day), endDate: new Date(start + until * day),
});

beforeAll(setupTestDB);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  user = await User.create({ role: "user", email: randomUUID() + "@example.com", name: "An" });
});
afterEach(async () => {
  vi.useRealTimers();
  await clearCollections();
});
afterAll(teardownTestDB);

it("HLV qua gói giữ role user nhưng đăng nhập với trần 14/30, xoay nền không đẩy hạn", async () => {
  await grant();
  const first = await login();
  const initial = await session(first);
  expect(first.user.role).toBe("user");
  expect(initial.idleExpiresAt.getTime()).toBe(start + 14 * day);
  expect(initial.absoluteExpiresAt.getTime()).toBe(start + 30 * day);
  at(13);
  const next = await refreshAppSession(first.refreshToken, "background");
  expect((await session(next.data)).idleExpiresAt).toEqual(initial.idleExpiresAt);
  at(14);
  await expect(refreshAppSession(next.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
});

it("có gói sau đăng nhập thì thu hẹp ở lần xoay nền, hết gói không dời trần 30 ngày", async () => {
  const first = await login();
  at(2);
  await grant(7);
  const next = await refreshAppSession(first.refreshToken, "background");
  const record = await session(next.data);
  expect(record.absoluteExpiresAt.getTime()).toBe(start + 30 * day);
  expect(record.idleExpiresAt.getTime()).toBe(start + 14 * day);
  at(5);
  const foreground = await refreshAppSession(next.data.refreshToken);
  expect((await session(foreground.data)).idleExpiresAt.getTime()).toBe(start + 19 * day);
  at(7);
  const after = await refreshAppSession(foreground.data.refreshToken);
  expect((await session(after.data)).absoluteExpiresAt.getTime()).toBe(start + 30 * day);
  at(30);
  await expect(refreshAppSession(after.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
});

it("không đổi thời hạn khách với gói hết đúng biên hoặc đã dừng", async () => {
  const expired = await grant(0);
  const first = await session(await login());
  expect(first.idleExpiresAt.getTime()).toBe(start + 30 * day);
  expect(first.absoluteExpiresAt.getTime()).toBe(start + 90 * day);
  await TrainerSubscription.updateOne({ _id: expired.id }, { isActive: false, endDate: new Date(start + day) });
  const second = await session(await login());
  expect(second.idleExpiresAt).toEqual(first.idleExpiresAt);
  expect(second.absoluteExpiresAt).toEqual(first.absoluteExpiresAt);
});

it("lần xoay nền của khách trước khi mua gói không làm mới mốc tương tác của HLV", async () => {
  const first = await login();
  at(13);
  const background = await refreshAppSession(first.refreshToken, "background");
  await grant();
  at(14);
  await expect(refreshAppSession(background.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
  expect((await session(first)).idleExpiresAt.getTime()).toBe(start + 14 * day);
});

it("không gia hạn phiên cũ ở mốc 14 ngày nhàn rỗi khi vừa được cấp gói HLV", async () => {
  const first = await login();
  at(14);
  const plan = await grant();
  await expect(refreshAppSession(first.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
  expect((await session(first)).idleExpiresAt.getTime()).toBe(start + 14 * day);
  await TrainerSubscription.updateOne({ _id: plan.id }, { isActive: false });
  await expect(refreshAppSession(first.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
});

it("đã qua thời hạn HLV mới thì thu hẹp vĩnh viễn dù gói bị dừng sau đó", async () => {
  const first = await login();
  at(24);
  const next = await refreshAppSession(first.refreshToken);
  const subscription = await grant();
  at(30);
  await expect(refreshAppSession(next.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
  await TrainerSubscription.updateOne({ _id: subscription.id }, { isActive: false });
  await expect(refreshAppSession(next.data.refreshToken)).rejects.toMatchObject({ code: "REFRESH_INVALID" });
});
