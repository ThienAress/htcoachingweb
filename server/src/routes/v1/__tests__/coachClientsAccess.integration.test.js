import { beforeEach, expect, it, vi } from "vitest";
import { coachCapabilitiesResponse, coachClientAttentionResponse, coachClientsResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import DailyJournal from "../../../models/DailyJournal.js";
import Order from "../../../models/Order.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import User from "../../../models/User.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const list = "/coach-clients";
const lessons = "/coach-schedules";
const dateKey = getVietnamDateKey();
const dayQuery = "?days=30&dateKey=" + dateKey;
let coach, root, other;
const read = (path = list) => coach("get", path);
const capabilities = async () => data(await read("/coach-capabilities").set("X-App-Coach-Clients", "1"), coachCapabilitiesResponse);
const assign = (client, trainer) => Order.create({
  userId: client.id, trainerId: trainer.id, name: client.name, email: client.email,
  package: "PT", sessions: 5, totalSessions: 5, status: "approved",
});

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", f.trainer.id);
  vi.stubEnv("APP_COACH_MEAL_FEED_ENABLED", "false");
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  coach = await f.signIn(f.trainer);
  root = list + "/" + f.user.id;
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
});

it("cả bảy đường dẫn chỉ nhận Bearer và từ chối tham số thừa", async () => {
  const id = f.user.id;
  for (const path of [
    list, root + dayQuery, root + "/photos/" + id + "/url?journalId=" + id, root + "/workout-plans",
    root + "/workout-plans/" + id, root + "/body-assessments", lessons,
  ]) {
    expect((await f.cookie("get", path)).status, path).toBe(401);
    expect((await read(path + (path.includes("?") ? "&" : "?") + "trainerId=" + id)).status, path).toBe(400);
  }
});

it("mục cần chú ý đếm cảm nhận mức cao trong bảy ngày, chỉ tính nhật ký đã gửi và chỉ HLV phụ trách thấy", async () => {
  const attentionPath = "/coach-attention-items/" + f.user.id;
  const attention = attentionPath + "?dateKey=" + dateKey;
  expect(data(await read(attention), coachClientAttentionResponse)).toEqual([]);
  const journal = (daysAgo, wellness, status = "submitted") => DailyJournal.create({
    clientId: f.user.id, dateKey: addDaysToDateKey(dateKey, -daysAgo), status, wellness,
  });
  await journal(1, { stress: 8, pain: 7, soreness: 7 });
  await journal(3, { stress: 9, pain: 6 });
  await journal(4, { soreness: 10 }, "draft");
  await journal(7, { soreness: 10 });
  const items = data(await read(attention), coachClientAttentionResponse);
  expect(items).toHaveLength(2);
  expect(items).toEqual(expect.arrayContaining([
    { code: "stress_high", dateKey: addDaysToDateKey(dateKey, -1), count: 2 },
    { code: "pain_high", dateKey: addDaysToDateKey(dateKey, -1), count: 1 },
  ]));

  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  expect((await f.cookie("get", attention)).status).toBe(401);
  expect((await f.send("get", attention)).status).toBe(403);
  expect((await read(attentionPath)).status).toBe(400);
  expect((await read(attention + "&trainerId=" + other.id)).status).toBe(400);
  const denied = await (await f.signIn(other))("get", attention);
  expect([denied.status, denied.body.code]).toEqual([404, "COACH_CLIENT_UNAVAILABLE"]);
  await f.endCoaching();
  expect((await read(attention)).status).toBe(404);
});

it("cờ mặc định đóng, từ chối cấu hình sai, giữ DTO cũ và tôn trọng công tắc Hôm nay", async () => {
  expect(data(await read("/coach-capabilities"), coachCapabilitiesResponse)).not.toHaveProperty("clientsEnabled");
  expect(await capabilities()).toMatchObject({ clientsEnabled: true, checkinEnabled: false });
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", undefined);
  expect((await read()).body.code).toBe("APP_COACH_CLIENTS_DISABLED");
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  for (const ids of ["", "*," + f.trainer.id, other.id, "sai"]) {
    vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", ids);
    expect((await read()).status).toBe(403);
  }
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  expect((await capabilities()).clientsEnabled).toBe(true);
  expect((await f.send("get", list)).status).toBe(403);
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "false");
  expect((await capabilities()).clientsEnabled).toBe(false);
  expect((await read(lessons)).status).toBe(403);
});

it("đọc lại vai trò và hạn gói HLV ở mỗi lần gọi trên cùng phiên", async () => {
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await User.updateOne({ _id: f.trainer.id }, { role: "admin" });
  expect(data(await read(), coachClientsResponse)).toHaveLength(1);
  await User.updateOne({ _id: f.trainer.id }, { role: "user" });
  expect((await read()).status).toBe(403);
  await TrainerSubscription.create({
    userId: f.trainer.id, startDate: new Date(), endDate: new Date(Date.now() + 60_000),
    planTitle: "Tiêu chuẩn", billingCycle: "month", amount: 0,
  });
  expect(data(await read(), coachClientsResponse)).toHaveLength(1);
  await TrainerSubscription.updateOne({ userId: f.trainer.id }, { endDate: new Date(0) });
  expect((await read(root + dayQuery)).status).toBe(403);
});

it("loại xung đột và tự xem, chặn HLV khác, khách hết buổi và gói chưa duyệt", async () => {
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  const otherCoach = await f.signIn(other);
  expect((await otherCoach("get", root + dayQuery)).status).toBe(404);
  expect((await read(list + "/" + f.trainer.id + dayQuery)).status).toBe(404);
  const order = await assign(f.user, other);
  expect(data(await read(), coachClientsResponse)).toEqual([]);
  expect((await read(root + dayQuery)).status).toBe(404);
  await Order.updateOne({ _id: order.id }, { status: "pending" });
  await User.updateOne({ _id: f.user.id }, { name: "0912345678" });
  const { sessions } = await Order.findById(f.order.id);
  expect(data(await read(), coachClientsResponse)).toEqual([{ id: f.user.id, name: "Khách hàng", sessions }]);
  const second = await assign(f.user, f.trainer);
  expect(data(await read(), coachClientsResponse)).toMatchObject([{ sessions: sessions + 5 }]);
  await Order.deleteOne({ _id: second.id });
  await f.endCoaching();
  expect(data(await read(), coachClientsResponse)).toEqual([]);
  for (const path of [dayQuery, "/workout-plans", "/workout-plans/" + f.order.id, "/body-assessments"]) {
    expect((await read(root + path)).status).toBe(404);
  }
  expect((await otherCoach("get", root + dayQuery)).status).toBe(404);
});
