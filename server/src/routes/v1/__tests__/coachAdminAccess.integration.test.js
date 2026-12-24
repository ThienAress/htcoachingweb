import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import {
  bookingResponse, coachCapabilitiesResponse, coachClientsResponse, coachPlanResponse, f1CustomerResponse, f1CustomersResponse,
  practiceCenterResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import CoachingHabit from "../../../models/CoachingHabit.js";
import F1Customer from "../../../models/F1Customer.js";
import Order from "../../../models/Order.js";
import TrainingSchedule from "../../../models/TrainingSchedule.js";
import WellnessTarget from "../../../models/WellnessTarget.js";
import WorkoutPlan from "../../../models/WorkoutPlan.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { coachInput } from "../coachClients.v1.routes.js";
import { customerFixture, data } from "./customerFixture.js";
import { customerOf } from "./f1CustomerFixture.js";

// Quản trị viên vào khu HLV của app như một HLV: chỉ thấy khách được giao cho chính tài khoản đó, dù web cho xem tất cả.
const f = customerFixture();
const today = getVietnamDateKey();
const lesson = () => ({
  clientRequestId: randomUUID(), clientId: f.user.id, occurrenceDateKey: addDaysToDateKey(today, 2), startTime: "17:00", endTime: "18:30",
  exerciseType: "Gym", notes: "",
});
const plan = () => ({
  clientRequestId: randomUUID(), clientId: f.user.id, title: "Chân", dateKey: today, trainerNote: "", status: "draft",
  sections: [{ name: "WARM UP", icon: "", exercises: [
    { name: "Goblet Squat", sets: "4", reps: "10", tempo: "", duration: "", coachingTips: "" },
  ] }],
});
const habit = () => ({
  requestId: randomUUID(), clientId: f.user.id, dateKey: today, title: "Đi bộ", description: "", category: "movement", daysOfWeek: [1, 3],
});
const target = () => ({ requestId: randomUUID(), expectedVersion: 0, targets: { sleepHours: 7.5, waterMl: 2500, steps: 8000 }, note: "" });
const form = () => ({
  fullName: "Trần Bảo Anh", age: 30, gender: "female", occupation: "Kế toán", phone: "0912345678", email: "anh@gmail.com",
});
const rights = async send => data(await send("get", "/coach-capabilities").set({
  "X-App-Coach-Clients": "1", "X-App-F1-Customers": "1",
}), coachCapabilitiesResponse);
let admin, asAdmin, coach;

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  vi.stubEnv("TODAY_WELLNESS_TARGET_WRITES_ENABLED", "true");
  vi.stubEnv("BODY_ASSESSMENT_WRITES_ENABLED", "true");
  admin = (await createTestUser({ email: "admin-coach@example.com", role: "admin" })).user;
  [asAdmin, coach] = [await f.signIn(admin), await f.signIn(f.trainer)];
});

it("mở cả mục Khách và F1, tắt cờ thì đóng lại", async () => {
  expect(await rights(asAdmin)).toMatchObject({ coachMode: true, customerMode: false, clientsEnabled: true, f1Enabled: true });
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  expect(await rights(asAdmin)).toMatchObject({ clientsEnabled: false, f1Enabled: false });
  for (const path of ["/coach-clients", "/f1-customers", "/practice-center"]) {
    expect((await asAdmin("get", path)).body.code, path).toBe("APP_COACH_CLIENTS_DISABLED");
  }
});

it("cổng HLV không chuyển quyền quản trị vào các dịch vụ phía sau", async () => {
  const req = { user: { id: admin.id, role: "admin" }, query: {}, body: {}, params: {} };
  const next = vi.fn();
  await coachInput()(req, {}, next);
  expect(next).toHaveBeenCalledWith();
  expect(req.coach).toEqual({ id: admin.id, role: "trainer" });
});

it("không đọc hay sửa được khách, lịch, giáo án, thói quen và khách F1 của HLV khác", async () => {
  const booked = data(await coach("post", "/coach-schedules").send(lesson()), bookingResponse, 201);
  const made = data(await coach("post", "/coach-workout-plans").send(plan()), coachPlanResponse, 201);
  const { customer } = await customerOf(f.trainer, 1);
  const saved = await coach("post", "/coach-habits").send(habit());
  expect(saved.status).toBe(201);
  const before = await Promise.all([TrainingSchedule, WorkoutPlan, F1Customer, CoachingHabit].map(Model => Model.find().sort("_id").lean()));

  const client = f.user.id;
  const id = "/f1-customers/" + customer.id;
  const day = "?days=30&dateKey=" + today;
  const { clientId: _client, ...habitEdit } = habit();
  const denied = [
    ["get", "/coach-clients/" + client + day], ["get", "/coach-clients/" + client + "/photos/" + client + "/url?journalId=" + client],
    ["get", "/coach-clients/" + client + "/workout-plans"], ["get", "/coach-clients/" + client + "/workout-plans/" + made.id],
    ["get", "/coach-clients/" + client + "/body-assessments"], ["get", "/coach-attention-items/" + client + "?dateKey=" + today],
    ["get", "/coach-body-assessments/" + client], ["get", "/coach-wellness-targets/" + client],
    ["get", "/coach-habits?clientId=" + client + "&dateKey=" + today], ["get", "/coach-online-workouts?clientId=" + client],
    ["get", "/coach-online-workouts/" + client + "/" + today], ["get", "/coach-online-workouts/" + client + "/" + today + "/comments"],
    ["get", "/coach-workout-plans/" + made.id], ["get", "/coach-workout-plans/" + made.id + "/comments"],
    ["post", "/coach-schedules", lesson()], ["put", "/coach-schedules/" + booked.id, { ...lesson(), revision: 0 }],
    ["delete", "/coach-schedules/" + booked.id, { clientRequestId: randomUUID(), revision: 0 }],
    ["post", "/coach-workout-plans", plan()], ["delete", "/coach-workout-plans/" + made.id],
    ["put", "/coach-wellness-targets/" + client, target()], ["post", "/coach-habits", habit()],
    ["put", "/coach-habits/" + saved.body.data.id, { ...habitEdit, expectedVersion: 1 }],
    ["get", id], ["delete", id], ["post", id + "/restore"], ["get", id + "/intake"], ["get", id + "/assessment"], ["get", id + "/summary"],
    ["get", id + "/phase-reviews"], ["delete", id + "/phase-reviews/1"], ["get", id + "/photos"], ["get", id + "/photos/front/url"],
    ["delete", id + "/photos/front"], ["get", id + "/prediction"], ["get", id + "/stage-photos/1"], ["get", id + "/stage-design"],
    ["get", id + "/report"], ["put", id + "/test-permission", { decision: "keep_hold", note: "" }],
  ];
  const codes = new Set();
  for (const [method, path, body] of denied) {
    const response = await asAdmin(method, path).send(body);
    expect(response.status, method + " " + path).toBe(404);
    codes.add(response.body.code);
  }
  // Đúng mã nghiệp vụ, không phải đường dẫn sai.
  expect([...codes].sort()).toEqual([
    "COACHING_HABIT_NOT_FOUND", "COACH_CLIENT_UNAVAILABLE", "F1_CUSTOMER_NOT_FOUND", "SCHEDULE_NOT_FOUND", "WORKOUT_PLAN_NOT_FOUND",
  ]);

  expect(data(await asAdmin("get", "/coach-clients"), coachClientsResponse)).toEqual([]);
  expect((await asAdmin("get", "/coach-schedules")).body.data.items).toEqual([]);
  expect((await asAdmin("get", "/coach-workout-plans")).body.data.items).toEqual([]);
  expect((await asAdmin("get", "/f1-customers")).body.data).toEqual([]);
  expect(await Promise.all([TrainingSchedule, WorkoutPlan, F1Customer, CoachingHabit].map(Model => Model.find().sort("_id").lean()))).toEqual(before);
  expect(await WellnessTarget.countDocuments()).toBe(0);
});

it("thấy khách được giao cho mình, và khách chưa có HLV khi là HLV chính", async () => {
  await Order.updateOne({ _id: f.order.id }, { trainerId: admin.id });
  expect(data(await asAdmin("get", "/coach-clients"), coachClientsResponse)).toMatchObject([{ id: f.user.id }]);
  expect(data(await coach("get", "/coach-clients"), coachClientsResponse)).toEqual([]);
  data(await asAdmin("post", "/coach-schedules").send(lesson()), bookingResponse, 201);
  data(await asAdmin("post", "/coach-workout-plans").send(plan()), coachPlanResponse, 201);

  await Order.updateOne({ _id: f.order.id }, { $unset: { trainerId: 1 } });
  expect(data(await asAdmin("get", "/coach-clients"), coachClientsResponse)).toEqual([]);
  vi.stubEnv("DEFAULT_ADMIN_TRAINER_ID", admin.id);
  expect(data(await asAdmin("get", "/coach-clients"), coachClientsResponse)).toMatchObject([{ id: f.user.id }]);
});

it("tạo khách F1 không bị tính hạn mức gói như trên web, gửi thử email được như HLV", async () => {
  await F1Customer.init();
  for (let index = 0; index < 4; index++) {
    const response = await asAdmin("post", "/f1-customers").send(form());
    expect(response.status, response.body.code).toBe(201);
    expect(f1CustomerResponse.safeParse(response.body).error).toBeUndefined();
  }
  const list = await asAdmin("get", "/f1-customers");
  expect(f1CustomersResponse.parse(list.body).data).toHaveLength(4);
  expect(await F1Customer.countDocuments({ assignedTrainerId: admin.id, createdBy: admin.id })).toBe(4);
  expect((await coach("get", "/f1-customers")).body.code).toBe("TRAINER_ENTITLEMENT_REQUIRED");
  expect(data(await asAdmin("get", "/practice-center"), practiceCenterResponse)).toMatchObject({ recipient: admin.email, quota: { limit: 10 } });
});
