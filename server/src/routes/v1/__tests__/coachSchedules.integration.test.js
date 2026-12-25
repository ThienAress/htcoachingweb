import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { bookingResponse, busyTimesResponse, coachSchedulesResponse, trainingWeekResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import Order from "../../../models/Order.js";
import TrainingSchedule from "../../../models/TrainingSchedule.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const path = "/coach-schedules";
const day = (days = 2) => addDaysToDateKey(getVietnamDateKey(), days);
const lesson = change => ({
  clientRequestId: randomUUID(), clientId: f.user.id, occurrenceDateKey: day(), startTime: "17:00", endTime: "18:30",
  exerciseType: "Gym", notes: "Tập chân", ...change,
});
const assign = (client, trainer) => Order.create({
  userId: client.id, trainerId: trainer.id, name: client.name, email: client.email,
  package: "PT", sessions: 5, totalSessions: 5, status: "approved",
});
let coach, other, asOther;
const book = change => coach("post", path).send(lesson(change));
const listing = async () => data(await coach("get", path), coachSchedulesResponse).items;

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  coach = await f.signIn(f.trainer);
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
  asOther = await f.signIn(other);
});

it("bốn thao tác đòi Bearer, quyền HLV, cờ bật và từ chối trường thừa", async () => {
  const url = path + "/" + f.user.id;
  const routes = [["get", path + "/busy-times?occurrenceDateKey=" + day()], ["post", path], ["put", url], ["delete", url]];
  for (const [method, target] of routes) {
    expect((await f.cookie(method, target)).status, method).toBe(401);
    expect((await f.send(method, target).send({})).status, method).toBe(403);
  }
  for (const change of [{ trainerId: other.id }, { color: "#000000" }, { startTime: "17:10" }, { exerciseType: " " }]) {
    expect((await book(change)).status).toBe(400);
  }
  expect((await coach("delete", path + "/abc").send({ clientRequestId: randomUUID(), revision: 0 })).status).toBe(400);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, target] of routes) expect((await coach(method, target)).body.code).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await TrainingSchedule.countDocuments()).toBe(0);
});

it("đặt, đổi khách, giờ và thời lượng nhiều lần, rồi hủy; khách thấy ngay và bấm lại không tạo thêm", async () => {
  const input = lesson();
  const { id } = data(await coach("post", path).send(input), bookingResponse, 201);
  expect(data(await coach("post", path).send(input), bookingResponse)).toMatchObject({ id, idempotentReplay: true });
  expect(await TrainingSchedule.findById(id)).toMatchObject({ createdByType: "trainer", color: "#3b82f6" });
  expect(await listing()).toMatchObject([{
    id, client: { id: f.user.id }, dateKey: day(), startTime: "17:00", endTime: "18:30", exerciseType: "Gym", revision: 0,
  }]);
  const week = data(await f.send("get", "/training-bookings/me?dateKey=" + day()), trainingWeekResponse);
  expect(week.items).toMatchObject([{ id, notes: "Tập chân", canEdit: false, canCancel: true }]);

  const url = path + "/" + id;
  const edit = lesson({ endTime: "19:00", exerciseType: "Yoga", notes: "", revision: 0 });
  expect(data(await coach("put", url).send(edit), bookingResponse).idempotentReplay).toBe(false);
  expect(data(await coach("put", url).send(edit), bookingResponse).idempotentReplay).toBe(true);
  const { user: second } = await createTestUser({ email: "second-client@example.com" });
  await assign(second, f.trainer);
  const move = lesson({ clientId: second.id, occurrenceDateKey: day(3), revision: 1 });
  data(await coach("put", url).send(move), bookingResponse);
  expect(await listing()).toMatchObject([{ id, client: { id: second.id }, dateKey: day(3), revision: 2 }]);

  const stale = await coach("delete", url).send({ clientRequestId: randomUUID(), revision: 1 });
  expect(stale.body).toMatchObject({ code: "STALE_REVISION" });
  const cancel = { clientRequestId: randomUUID(), revision: 2 };
  expect(data(await coach("delete", url).send(cancel), bookingResponse).idempotentReplay).toBe(false);
  expect(data(await coach("delete", url).send(cancel), bookingResponse).idempotentReplay).toBe(true);
  expect(await listing()).toEqual([]);
  const audits = await AuditLog.find({ targetId: id }).lean();
  expect(audits).toHaveLength(4);
});

it("không đụng được lịch và khách của HLV khác, chính mình hoặc khách đã hết buổi", async () => {
  const { user: foreign } = await createTestUser({ email: "foreign-client@example.com" });
  await assign(foreign, other);
  const { id } = data(await asOther("post", path).send(lesson({ clientId: foreign.id })), bookingResponse, 201);
  const url = path + "/" + id;
  const missing = path + "/" + f.user.id;
  for (const target of [url, missing]) {
    for (const [method, body] of [["put", lesson({ revision: 0 })], ["delete", { clientRequestId: randomUUID(), revision: 0 }]]) {
      const result = await coach(method, target).send(body);
      expect(result.status).toBe(404);
      expect(result.body.code).toBe("SCHEDULE_NOT_FOUND");
    }
  }
  expect(await TrainingSchedule.findById(id)).toMatchObject({ status: "scheduled", revision: 0, startTime: "17:00" });
  for (const clientId of [foreign.id, f.trainer.id, f.trainer.id.toUpperCase(), "f".repeat(24)]) {
    const result = await book({ clientId });
    expect(result.status, clientId).toBe(404);
    expect(result.body.code).toBe("COACH_CLIENT_UNAVAILABLE");
  }
  await f.endCoaching();
  expect((await book()).body.code).toBe("COACH_CLIENT_UNAVAILABLE");
  expect(await TrainingSchedule.countDocuments()).toBe(1);
});

it("báo trùng ngày của khách hoặc trùng giờ của HLV, giờ bận chỉ gồm lịch của mình", async () => {
  const { user: second } = await createTestUser({ email: "second-client@example.com" });
  const { user: foreign } = await createTestUser({ email: "foreign-client@example.com" });
  await Promise.all([assign(second, f.trainer), assign(foreign, other)]);
  const input = lesson();
  const results = await Promise.all([coach("post", path).send(input), coach("post", path).send(input)]);
  expect(results.map(result => result.status).sort()).toEqual([200, 201]);
  data(await asOther("post", path).send(lesson({ clientId: foreign.id, startTime: "08:00", endTime: "09:00" })), bookingResponse, 201);
  for (const change of [{ startTime: "20:00", endTime: "21:00" }, { clientId: second.id, startTime: "18:15", endTime: "19:00" }]) {
    const result = await book(change);
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ code: "COACH_SCHEDULE_CONFLICT", message: expect.stringContaining("Khách đã có buổi") });
  }
  data(await book({ clientId: second.id, startTime: "18:30", endTime: "19:00" }), bookingResponse, 201);
  const busy = data(await coach("get", path + "/busy-times?occurrenceDateKey=" + day()), busyTimesResponse);
  expect(busy).toEqual([{ startTime: "17:00", endTime: "18:30" }, { startTime: "18:30", endTime: "19:00" }]);
  expect((await book({ occurrenceDateKey: day(-1) })).status).toBe(400);
  expect((await book({ occurrenceDateKey: day(4), startTime: "08:00", endTime: "13:00" })).status).toBe(400);
});
