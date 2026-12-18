import { randomUUID } from "node:crypto";
import * as schemas from "@htcoaching/contracts";
import { expect, it, vi } from "vitest";
import { createTestUser } from "../../../__tests__/setup.js";
import DailyJournal from "../../../models/DailyJournal.js";
import DailyJournalRevision from "../../../models/DailyJournalRevision.js";
import CoachingHabit from "../../../models/CoachingHabit.js";
import WellnessTarget from "../../../models/WellnessTarget.js";
import { createCoachingHabit } from "../../../services/coachingHabit.service.js";
import { addDaysToDateKey, getVietnamDateKey } from "../../../utils/dateKey.js";
import { command, customerFixture, data } from "./customerFixture.js";

const member = customerFixture();
const day = getVietnamDateKey();
const base = "/daily-journals/" + day;
const target = "/wellness-targets/me?dateKey=" + day;
const habits = "/coaching-habits";
const list = habits + "/me?dateKey=" + day;
const timeline = base + "/timeline";
const submit = base + "/submit";
const correct = base + "/corrections";
const mark = (habitId, status = "completed") => ({ habitCompletions: [{ habitId, status }] });
const definition = () => ({
  requestId: randomUUID(), title: "Đi bộ", category: "movement", visibility: "shared",
  schedule: { startDateKey: day, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
});
const send = (...args) => member.send(...args);
const read = response => data(response, schemas.journalDayResponse);
const create = async () => data(await send("post", habits).send(definition()), schemas.habitResponse, 201);
const items = async () => data(await send("get", list), schemas.habitListResponse).items;
const coachHabit = async () => (await createCoachingHabit({
  actor: { id: member.trainer.id, role: "trainer" }, clientId: member.user.id, input: definition(),
})).data._id;

it("mọi thao tác cần Bearer, từ chối cookie, ngày sai, trường ngoài hợp đồng và cờ tắt", async () => {
  const path = habits + "/" + member.user.id;
  await member.checkRoutes([
    ["get", base], ["put", base], ["post", submit], ["post", correct], ["get", timeline],
    ["get", target], ["get", list], ["post", habits], ["put", path], ["post", path + "/status"],
  ]);
  expect((await send("get", "/daily-journals/2026-02-30")).status).toBe(400);
  expect((await send("put", base).send({ ...command(0), patch: { nutrition: {} } })).status).toBe(400);
  expect((await send("post", habits).send({ ...definition(), clientId: member.user.id })).status).toBe(400);
  expect((await send("get", "/daily-journals/" + addDaysToDateKey(day, -8))).body.data.canEdit).toBe(false);
  const tomorrow = "/daily-journals/" + addDaysToDateKey(day, 1);
  expect((await send("put", tomorrow).send({ ...command(0), patch: { wellness: { steps: 1 } } })).status).toBe(409);
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "false");
  expect((await send("get", base)).status).toBe(503);
});

it("cùng ngày, ghi bữa và sức khỏe song song rồi xen kẽ đánh dấu, nộp, sửa và gửi lại", async () => {
  expect(read(await send("get", base))).toMatchObject({ canEdit: true, revision: 0, journalId: null });
  const habit = await create();
  const meal = () => send("put", base + "/meals/" + randomUUID())
    .send({ mode: "manual", status: "eaten", description: "Táo" });
  const save = { ...command(0), patch: { wellness: { sleepHours: 8, steps: 1000 } } };
  const [food, wellness] = await Promise.all([meal(), send("put", base).send(save)]);
  data(food, schemas.mealDayResponse);
  expect(read(wellness).wellness.sleepHours).toBe(8);
  expect(read(await send("put", base).send(save)).revision).toBe(2);
  const stale = { ...command(0), patch: { wellness: { steps: 2 } } };
  expect((await send("put", base).send(stale)).status).toBe(409);
  data(await meal(), schemas.mealDayResponse);
  const update = { ...command(2), patch: mark(habit.id) };
  expect(read(await send("put", base).send(update)).revision).toBe(4);
  expect(read(await send("put", base).send(update)).revision).toBe(4);
  const body = { ...command(4), patch: { wellness: { pain: 0 }, notes: { shared: "Tốt" } } };
  const attempts = await Promise.all([send("post", submit).send(body), send("post", submit).send(body)]);
  for (const response of attempts) expect(read(response)).toMatchObject({ status: "submitted", revision: 5 });
  expect((await send("put", base).send({ ...save, ...command(5) })).status).toBe(409);
  data(await meal(), schemas.mealDayResponse);
  const edit = { ...command(5), patch: { wellness: { steps: 2000 } } };
  for (let i = 0; i < 2; i++) {
    expect(read(await send("post", correct).send(edit))).toMatchObject({
      correctionCount: 1, wellness: { sleepHours: 8, steps: 2000, pain: 0 }, sharedNote: "Tốt", revision: 7,
    });
  }
  const again = { ...command(7), patch: mark(habit.id, "skipped"), reason: "Cập nhật" };
  expect((await send("post", correct).send(again)).body.code).toBe("JOURNAL_CORRECTION_LIMIT_REACHED");
  expect((await items())[0].completion).toBe("completed");
  expect(data(await send("get", base + "/nutrition"), schemas.mealDayResponse).entries).toHaveLength(3);
  expect(await DailyJournal.countDocuments()).toBe(1);
  expect(await DailyJournalRevision.countDocuments()).toBe(7);
  expect(data(await send("get", timeline), schemas.journalTimelineResponse)[0].label).toMatch(/cập nhật/i);
});

it("chỉ hiện mục tiêu áp dụng, trạng thái và chuỗi ngày theo đúng thói quen", async () => {
  const targets = { sleepHours: 8, steps: 6000, waterMl: 2000 };
  expect(data(await send("get", target), schemas.wellnessTargetResponse)).toBeNull();
  await WellnessTarget.create({
    clientId: member.user.id, trainerIdAtCreation: member.trainer.id, updatedByActorId: member.trainer.id,
    updatedByRole: "trainer", version: 1, targets, note: "Từ hôm nay", effectiveFromDateKey: day,
    commandRequestId: randomUUID(), payloadFingerprint: "a".repeat(64),
  });
  expect(data(await send("get", target), schemas.wellnessTargetResponse)).toEqual({ targets, note: "Từ hôm nay" });
  const id = await coachHabit();
  const personal = await create();
  read(await send("put", base).send({ ...command(0), patch: mark(id) }));
  read(await send("post", submit).send(command(1)));
  const patch = mark(personal.id, "skipped");
  expect((await send("post", correct).send({ ...command(2), patch })).status).toBe(400);
  read(await send("post", correct).send({ ...command(2), patch, reason: "Đổi lịch" }));
  const result = await items();
  expect(result.find(item => item.id === id)).toMatchObject({ currentStreak: 1, completion: "completed" });
  expect(result.find(item => item.id === personal.id).completion).toBe("skipped");
});

it("tạo, đổi tên, tạm dừng, bật lại và lưu trữ đúng phiên bản, chặn sửa của người khác", async () => {
  const input = definition();
  const created = data(await send("post", habits).send(input), schemas.habitResponse, 201);
  expect(data(await send("post", habits).send(input), schemas.habitResponse)).toEqual(created);
  const update = { ...definition(), expectedVersion: 1, title: "Đi bộ 15 phút" };
  const status = { expectedVersion: 1, requestId: randomUUID(), status: "paused" };
  const { user } = await createTestUser({ email: "other-journal@example.com" });
  const other = await member.signIn(user);
  const path = habits + "/" + created.id;
  expect((await other("put", path).send(update)).status).toBe(404);
  expect((await other("post", path + "/status").send(status)).status).toBe(404);
  const assigned = await coachHabit();
  expect((await send("put", habits + "/" + assigned).send(update)).status).toBe(404);
  expect((await send("put", base).send({ ...command(0), patch: mark(user.id) })).status).toBe(404);
  let latest = data(await send("put", path).send(update), schemas.habitResponse);
  expect(data(await send("put", path).send(update), schemas.habitResponse)).toEqual(latest);
  expect((await send("post", path + "/status").send(status)).status).toBe(409);
  for (const value of ["paused", "active", "archived"]) {
    const body = { expectedVersion: latest.version, requestId: randomUUID(), status: value };
    const url = habits + "/" + latest.id + "/status";
    latest = data(await send("post", url).send(body), schemas.habitResponse);
    expect(latest.status).toBe(value);
    expect(data(await send("post", url).send(body), schemas.habitResponse)).toEqual(latest);
  }
  expect(await CoachingHabit.countDocuments({ createdByRole: "user" })).toBe(5);
  expect((await items()).some(item => item.id === latest.id)).toBe(false);
});

it("đổi tên từ app giữ mục tiêu và đơn vị cũ không có trên biểu mẫu", async () => {
  const stored = { target: 30, unit: "phút" };
  const created = await createCoachingHabit({
    actor: { id: member.user.id, role: "user" }, input: { ...definition(), ...stored },
  });
  const url = habits + "/" + created.data._id;
  const update = { ...definition(), title: "Đi bộ chiều", expectedVersion: 1 };
  const next = data(await send("put", url).send(update), schemas.habitResponse);
  expect(next).not.toHaveProperty("target");
  expect(next).not.toHaveProperty("unit");
  expect(await CoachingHabit.findById(next.id).select("target unit").lean()).toMatchObject(stored);
  expect(data(await send("put", url).send(update), schemas.habitResponse).id).toBe(next.id);
});

it("ưu tiên coaching, sau đó chỉ tự lưu riêng tư, chặn khi hết quyền", async () => {
  const assigned = await coachHabit();
  const subscription = await member.addFitness();
  expect(read(await send("get", base)).accessMode).toBe("coaching");
  await member.endCoaching();
  expect((await items())).toHaveLength(0);
  expect((await create()).visibility).toBe("private");
  expect((await send("put", base).send({ ...command(0), patch: mark(assigned) })).status).toBe(404);
  const saved = read(await send("put", base).send({
    ...command(0), patch: { wellness: { sleepHours: 6 }, notes: { shared: "Ẩn" } },
  }));
  expect(saved).toMatchObject({ accessMode: "self_managed", sharedNote: null, status: "draft" });
  expect((await send("post", submit).send(command(1))).status).toBe(403);
  for (const path of [target, timeline]) expect((await send("get", path)).status).toBe(403);
  await subscription.updateOne({ status: "expired" });
  for (const path of [base, list, target, timeline]) expect((await send("get", path)).status).toBe(403);
  expect((await send("put", base).send({ ...command(1), patch: { wellness: { stress: 1 } } })).status).toBe(403);
});

it("tính giới hạn trên cả ngày, giữ lượt cũ khi đổi phiên bản và không vượt 20 lượt", async () => {
  const records = [];
  for (let i = 0; i < 21; i++) {
    const result = await createCoachingHabit({
      actor: { id: member.user.id, role: "user" }, input: { ...definition(), title: "Đi bộ " + i },
    });
    records.push(result.data._id);
  }
  const patch = { habitCompletions: records.slice(0, 20).map(habitId => ({ habitId, status: "completed" })) };
  read(await send("put", base).send({ ...command(0), patch }));
  const over = await send("put", base).send({ ...command(1), patch: mark(records[20]) });
  expect(over.body.code).toBe("HABIT_LIMIT_REACHED");
  const change = send("put", habits + "/" + records[0]).send({ ...definition(), expectedVersion: 1 });
  const updated = data(await change, schemas.habitResponse);
  const latest = (await items()).find(item => item.id === updated.id);
  expect(latest.completion).toBe("completed");
  read(await send("put", base).send({ ...command(1), patch: mark(updated.id, "skipped") }));
  expect((await DailyJournal.findOne({ clientId: member.user.id })).habitCompletions).toHaveLength(20);
});
