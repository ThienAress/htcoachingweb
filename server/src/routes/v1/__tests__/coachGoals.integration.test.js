import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { coachTargetResponse, habitListResponse, habitResponse, wellnessTargetResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import CoachingHabit from "../../../models/CoachingHabit.js";
import DailyJournal from "../../../models/DailyJournal.js";
import Order from "../../../models/Order.js";
import WellnessTarget from "../../../models/WellnessTarget.js";
import { addDaysToDateKey, getAppDayOfWeek, getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const today = getVietnamDateKey();
const monday = addDaysToDateKey(today, -getAppDayOfWeek(today));
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const targetPath = clientId => "/coach-wellness-targets/" + (clientId ?? f.user.id);
const listPath = (dateKey = today, clientId = f.user.id) => "/coach-habits?clientId=" + clientId + "&dateKey=" + dateKey;
const goal = change => ({
  requestId: randomUUID(), expectedVersion: 0, targets: { sleepHours: 7.5, waterMl: 2500, steps: 8000 }, note: "Ngủ trước 23 giờ", ...change,
});
const habit = change => ({
  requestId: randomUUID(), clientId: f.user.id, dateKey: today, title: "Đi bộ 20 phút", description: "Sau bữa tối",
  category: "movement", daysOfWeek: everyDay, ...change,
});
const edit = (version, change) => {
  const { clientId: _client, ...input } = habit(change);
  return { ...input, expectedVersion: version };
};
let coach, asOther;
const listing = async dateKey => data(await coach("get", listPath(dateKey)), habitListResponse).items;
const assign = async change => data(await coach("post", "/coach-habits").send(habit(change)), habitResponse, 201);

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  vi.stubEnv("TODAY_WELLNESS_TARGET_WRITES_ENABLED", "true");
  coach = await f.signIn(f.trainer);
  asOther = await f.signIn((await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user);
});

it("mọi thao tác đòi Bearer, quyền HLV, cờ bật và từ chối trường thừa", async () => {
  const url = "/coach-habits/" + f.user.id;
  const routes = [
    ["get", targetPath()], ["put", targetPath()], ["get", listPath()], ["post", "/coach-habits"], ["put", url], ["post", url + "/archive"],
  ];
  for (const [method, path] of routes) {
    expect((await f.cookie(method, path)).status, path).toBe(401);
    expect((await f.send(method, path).send(method === "get" ? undefined : {})).status, path).toBe(403);
  }
  for (const change of [{ clientId: f.user.id }, { targets: { sleepHours: 8 } }, { note: 5 }]) {
    expect((await coach("put", targetPath()).send(goal(change))).status).toBe(400);
  }
  for (const change of [{ visibility: "private" }, { target: 1 }, { daysOfWeek: [] }, { title: " " }]) {
    expect((await coach("post", "/coach-habits").send(habit(change))).status).toBe(400);
  }
  expect((await coach("get", listPath() + "&trainerId=" + f.trainer.id)).status).toBe(400);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, path] of routes) expect((await coach(method, path)).body.code, path).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(await CoachingHabit.countDocuments()).toBe(0);
  expect(await WellnessTarget.countDocuments()).toBe(0);
});

it("đặt rồi sửa mục tiêu, khách thấy ngay, bấm lại không tạo thêm và bản cũ bị từ chối", async () => {
  expect(data(await coach("get", targetPath()), coachTargetResponse)).toBeNull();
  const first = goal();
  const saved = data(await coach("put", targetPath()).send(first), coachTargetResponse, 201);
  expect(saved).toEqual({ version: 1, targets: first.targets, note: "Ngủ trước 23 giờ" });
  expect(data(await coach("put", targetPath()).send(first), coachTargetResponse)).toEqual(saved);
  expect(data(await f.send("get", "/wellness-targets/me?dateKey=" + today), wellnessTargetResponse))
    .toEqual({ targets: first.targets, note: "Ngủ trước 23 giờ" });

  const stale = await coach("put", targetPath()).send(goal({ note: "Bản cũ" }));
  expect(stale.status).toBe(409);
  expect(stale.body).toMatchObject({ code: "WELLNESS_TARGET_VERSION_CONFLICT", message: expect.stringContaining("Mục tiêu vừa") });
  const reused = await coach("put", targetPath()).send({ ...first, note: "Đổi nội dung" });
  expect(reused.body.code).toBe("REQUEST_ID_REUSED");
  const next = goal({ expectedVersion: 1, targets: { sleepHours: 8, waterMl: 3000, steps: 10000 }, note: "" });
  expect(data(await coach("put", targetPath()).send(next), coachTargetResponse)).toMatchObject({ version: 2, note: "" });
  expect(data(await coach("get", targetPath()), coachTargetResponse)).toMatchObject({ version: 2, targets: next.targets });
  expect(await WellnessTarget.countDocuments()).toBe(2);
  const audits = await AuditLog.find({ action: "write_wellness_target" }).lean();
  expect(audits.map(item => [String(item.actorId), item.actorRole])).toEqual([[f.trainer.id, "trainer"], [f.trainer.id, "trainer"]]);
});

it("giao thói quen cả tuần, khách thấy, sửa sang tuần sau rồi xóa", async () => {
  const input = habit({ daysOfWeek: [4, 0, 2] });
  const created = data(await coach("post", "/coach-habits").send(input), habitResponse, 201);
  expect(created).toMatchObject({
    version: 1, createdByRole: "trainer", visibility: "shared", status: "active",
    schedule: { daysOfWeek: [0, 2, 4], startDateKey: monday, endDateKey: addDaysToDateKey(monday, 6) },
  });
  expect(data(await coach("post", "/coach-habits").send(input), habitResponse)).toEqual(created);
  const mine = data(await f.send("get", "/coaching-habits/me?dateKey=" + today), habitListResponse).items;
  expect(mine).toMatchObject([{ id: created.id, title: "Đi bộ 20 phút" }]);

  const url = "/coach-habits/" + created.id;
  const change = edit(1, { title: "Đi bộ 30 phút", dateKey: addDaysToDateKey(today, 7) });
  const updated = data(await coach("put", url).send(change), habitResponse);
  expect(updated).toMatchObject({ version: 2, title: "Đi bộ 30 phút", schedule: { startDateKey: addDaysToDateKey(monday, 7) } });
  expect(data(await coach("put", url).send(change), habitResponse)).toEqual(updated);
  const stale = await coach("put", url).send(edit(1));
  expect(stale.body).toMatchObject({ code: "COACHING_HABIT_VERSION_CONFLICT" });
  expect(await listing()).toMatchObject([{ id: updated.id, scheduledToday: false }]);

  const removal = { requestId: randomUUID(), expectedVersion: 2 };
  const target = "/coach-habits/" + updated.id + "/archive";
  expect(data(await coach("post", target).send(removal), habitResponse).status).toBe("archived");
  data(await coach("post", target).send(removal), habitResponse);
  expect(await listing()).toEqual([]);
});

it("giữ chỉ số đích web đã đặt khi sửa trên app", async () => {
  const { id } = await assign();
  await CoachingHabit.updateOne({ _id: id }, { target: 20, unit: "phút" });
  const updated = data(await coach("put", "/coach-habits/" + id).send(edit(1, { title: "Đi bộ nhanh" })), habitResponse);
  expect(await CoachingHabit.findById(updated.id)).toMatchObject({ target: 20, unit: "phút", title: "Đi bộ nhanh" });
});

it("đánh dấu của khách chỉ hiện sau khi khách gửi nhật ký, thói quen riêng của khách không lộ", async () => {
  await assign();
  const { lineageKey, version, _id } = await CoachingHabit.findOne().lean();
  const day = await DailyJournal.create({
    clientId: f.user.id, dateKey: today, status: "draft",
    habitCompletions: [{
      habitId: _id, lineageKey, version, titleSnapshot: "Đi bộ 20 phút", status: "completed", recordedAt: new Date(),
    }],
  });
  expect(await listing()).toMatchObject([{ completion: null }]);
  await DailyJournal.updateOne({ _id: day.id }, { status: "submitted" });
  expect(await listing()).toMatchObject([{ completion: "completed", scheduledToday: true }]);
  const own = { category: "mindset", schedule: { daysOfWeek: everyDay, startDateKey: today } };
  for (const [title, visibility] of [["Riêng", "private"], ["Chia sẻ", "shared"]]) {
    data(await f.send("post", "/coaching-habits").send({ requestId: randomUUID(), title, visibility, ...own }), habitResponse, 201);
  }
  const items = await listing();
  expect(items.map(item => item.title)).toEqual(["Đi bộ 20 phút", "Chia sẻ"]);
  const shared = "/coach-habits/" + items[1].id;
  expect((await coach("put", shared).send(edit(1))).body.code).toBe("COACHING_HABIT_NOT_FOUND");
  expect((await coach("post", shared + "/archive").send({ requestId: randomUUID(), expectedVersion: 1 })).status).toBe(404);
});

it("không đọc hay ghi được khách và thói quen của HLV khác, chính mình hoặc khách đã hết buổi", async () => {
  const { id } = await assign();
  const url = "/coach-habits/" + id;
  const archive = { requestId: randomUUID(), expectedVersion: 1 };
  for (const target of [url, "/coach-habits/" + f.user.id]) {
    expect((await asOther("put", target).send(edit(1))).body.code).toBe("COACHING_HABIT_NOT_FOUND");
    expect((await asOther("post", target + "/archive").send(archive)).body.code).toBe("COACHING_HABIT_NOT_FOUND");
  }
  const blocked = async (as, clientId) => {
    const results = [
      await as("get", targetPath(clientId)), await as("put", targetPath(clientId)).send(goal()),
      await as("get", listPath(today, clientId)), await as("post", "/coach-habits").send(habit({ clientId })),
    ];
    for (const result of results) {
      expect(result.status).toBe(404);
      expect(result.body.code).toBe("COACH_CLIENT_UNAVAILABLE");
    }
  };
  await blocked(asOther, f.user.id);
  await blocked(coach, f.trainer.id);
  await blocked(coach, "f".repeat(24));
  await Order.updateOne({ _id: f.order.id }, { sessions: 0 });
  await blocked(coach, f.user.id);
  expect((await coach("put", url).send(edit(1))).body.code).toBe("COACH_CLIENT_UNAVAILABLE");
  expect((await coach("post", url + "/archive").send(archive)).body.code).toBe("COACH_CLIENT_UNAVAILABLE");
  expect(await CoachingHabit.countDocuments()).toBe(1);
  expect(await WellnessTarget.countDocuments()).toBe(0);
});

it("khi máy chủ tạm dừng ghi thì không lưu gì", async () => {
  vi.stubEnv("TODAY_WELLNESS_TARGET_WRITES_ENABLED", "false");
  vi.stubEnv("TODAY_HABIT_WRITES_ENABLED", "false");
  expect((await coach("put", targetPath()).send(goal())).status).toBe(503);
  expect((await coach("post", "/coach-habits").send(habit())).status).toBe(503);
  expect(await CoachingHabit.countDocuments()).toBe(0);
  expect(await WellnessTarget.countDocuments()).toBe(0);
});
