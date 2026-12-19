import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  bodyAssessmentsResponse, coachClientResponse,
  coachSchedulesResponse, mealPhotoUrlResponse, workoutPlanListResponse, workoutPlanResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import BodyAssessment from "../../../models/BodyAssessment.js";
import CoachingDay from "../../../models/CoachingDay.js";
import CoachingHabit from "../../../models/CoachingHabit.js";
import DailyJournal from "../../../models/DailyJournal.js";
import MealPhoto from "../../../models/MealPhoto.js";
import Order from "../../../models/Order.js";
import TrainingSchedule from "../../../models/TrainingSchedule.js";
import WeeklyCheckin from "../../../models/WeeklyCheckin.js";
import WorkoutPlan from "../../../models/WorkoutPlan.js";
import { newMealStorageKey, setImageMediaAdapterForTests } from "../../../services/imageMedia.service.js";
import { addDaysToDateKey, getAppDayOfWeek, getMonthWeekPeriod, getVietnamDateKey, getVietnamDayRangeUtc } from "../../../utils/dateKey.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const list = "/coach-clients";
const lessons = "/coach-schedules";
const dateKey = getVietnamDateKey();
const weekStartDateKey = getMonthWeekPeriod(dateKey).startDateKey;
const dayQuery = "?days=30&dateKey=" + dateKey;
const sign = vi.fn(async () => "https://media.invalid/photo");
let coach, root, other;
const read = (path = list) => coach("get", path);
const overview = async () => data(await read(root + dayQuery), coachClientResponse);
const assign = (client, trainer) => Order.create({
  userId: client.id, trainerId: trainer.id, name: client.name, email: client.email,
  package: "PT", sessions: 5, totalSessions: 5, status: "approved",
});

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", f.trainer.id);
  vi.stubEnv("APP_COACH_MEAL_FEED_ENABLED", "false");
  vi.stubEnv("APP_CHECKIN_ENABLED", "false");
  setImageMediaAdapterForTests({ sign });
  coach = await f.signIn(f.trainer);
  root = list + "/" + f.user.id;
  other = (await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user;
});
afterEach(() => {
  sign.mockClear();
  setImageMediaAdapterForTests(null);
});

it("chỉ trả tám chỉ số, ghi chú chung, thói quen chia sẻ và số đo đã nộp", async () => {
  const clientId = f.user.id;
  const trainerId = f.trainer.id;
  const habits = await CoachingHabit.create(["private", "shared"].map(visibility => ({
    clientId, trainerIdAtCreation: trainerId, createdById: clientId, createdByRole: "user",
    lineageKey: randomUUID(), version: 1, status: "active", title: visibility === "shared" ? "Đi bộ" : "Riêng tư",
    category: "recovery", schedule: { daysOfWeek: [getAppDayOfWeek(dateKey)], startDateKey: dateKey }, visibility,
    commandActorId: clientId, commandType: "create", commandRequestId: randomUUID(), payloadFingerprint: "a".repeat(64),
  })));
  const wellness = { sleepHours: 7, waterMl: 1500, steps: 5000, energy: 8, hunger: 4, stress: 2, soreness: 1, pain: 3 };
  const day = await DailyJournal.create({
    clientId, dateKey, trainerIdAtCreation: trainerId, wellness: { ...wellness, painArea: "Riêng tư" },
    notes: { private: "Riêng tư", shared: "Ngủ ngon" },
    habitCompletions: habits.map(item => ({
      habitId: item.id, lineageKey: item.lineageKey, version: 1, titleSnapshot: item.title,
      status: "completed", recordedAt: new Date(),
    })),
  });
  const draft = await overview();
  expect(draft.journal).toBeNull();
  expect(draft.progress.wellness.daily).toEqual([]);
  expect(draft.habits).toMatchObject([{ title: "Đi bộ", completion: null }]);
  await DailyJournal.updateOne({ _id: day.id }, { status: "submitted", submittedAt: new Date() });
  await WeeklyCheckin.create({
    clientId, trainerIdAtCreation: trainerId, weekStartDateKey, body: { weightKg: 61 },
    status: "submitted", submittedAt: new Date(), revision: 1,
  });
  await CoachingDay.create({
    userId: clientId, trainerId, dateString: dateKey, date: getVietnamDayRangeUtc(dateKey).start,
    title: "Tập chân", exercises: [{ name: "Lunge", sets: 2, reps: "8", clientFeedbackNote: "Ổn" }],
  });
  const view = await overview();
  expect(view.journal).toEqual({ wellness, sharedNote: "Ngủ ngon" });
  expect(view.habits).toMatchObject([{ title: "Đi bộ", completion: "completed" }]);
  expect(view.weekly.body.weightKg).toBe(61);
  expect(view.coachingDay.exercises).toMatchObject([{ name: "Lunge", feedback: "Ổn" }]);
  expect(view.progress.wellness.daily).toEqual([{ ...wellness, dateKey }]);
  expect(JSON.stringify(view)).not.toMatch(/Riêng tư|painArea|@/);
});

it("ẩn phản hồi của HLV trước và báo tạm lỗi khi nguồn nhật ký gián đoạn", async () => {
  await CoachingDay.create({
    userId: f.user.id, trainerId: other.id, dateString: dateKey, date: getVietnamDayRangeUtc(dateKey).start,
    title: "Buổi trước", clientFeedbackText: "Riêng tư",
  });
  expect((await overview()).coachingDay).toBeNull();
  const source = vi.spyOn(DailyJournal, "findOne").mockImplementationOnce(() => { throw new Error("Riêng tư"); });
  try {
    const response = await read(root + dayQuery);
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("COACH_CLIENT_READ_FAILED");
    expect(JSON.stringify(response.body)).not.toContain("Riêng tư");
  } finally {
    source.mockRestore();
  }
});

it("báo cáo ăn nộp riêng dùng ảnh ký đúng khách, ngày và quyền hiện tại", async () => {
  const photo = await MealPhoto.create({
    userId: f.user.id, clientKey: randomUUID(), status: "attached", dateKey, entryId: randomUUID(),
    storageKey: newMealStorageKey(), width: 320, height: 240, bytes: 1234, readyAt: new Date(),
  });
  const journal = await DailyJournal.create({
    clientId: f.user.id, dateKey, nutrition: { entries: [{
      entryId: photo.entryId, mode: "manual", status: "eaten", recordedAt: new Date(),
      photoId: photo.id, labelSnapshot: "Bữa phụ", mealName: "Bưởi", note: "Riêng tư",
    }] },
  });
  const path = "/photos/" + photo.id + "/url?journalId=" + journal.id;
  expect((await overview()).nutrition).toBeNull();
  expect((await read(root + path)).status).toBe(404);
  await DailyJournal.updateOne({ _id: journal.id }, { "nutrition.submittedAt": new Date() });
  const detail = await overview();
  expect(detail.journal).toBeNull();
  expect(detail.nutrition).toMatchObject({ id: journal.id, entries: [{ name: "Bưởi", photoId: photo.id }] });
  expect(JSON.stringify(detail)).not.toContain("Riêng tư");
  expect(data(await read(root + path), mealPhotoUrlResponse).url).toBe("https://media.invalid/photo");
  const { user: second } = await createTestUser({ email: "second-client@example.com" });
  await assign(second, f.trainer);
  expect((await read(list + "/" + second.id + path)).status).toBe(404);
  await Order.updateOne({ _id: f.order.id }, { trainerId: other.id });
  expect((await read(root + path)).status).toBe(404);
  expect(sign).toHaveBeenCalledTimes(1);
});

it("lọc đúng HLV giao giáo án và chỉ lấy bản đo cơ thể đã công bố", async () => {
  const clientId = f.user.id;
  const create = trainerId => WorkoutPlan.create({
    clientId, trainerId, clientName: "Khách", clientEmail: f.user.email, title: "Chân",
    planDate: new Date(), status: "published", sections: [{ name: "Chân", exercises: [{ name: "Squat" }] }],
  });
  const own = await create(f.trainer.id);
  const foreign = await create(other.id);
  const plans = root + "/workout-plans";
  expect(data(await read(plans), workoutPlanListResponse).items.map(item => item.id)).toEqual([own.id]);
  expect(data(await read(plans + "/" + own.id), workoutPlanResponse).title).toBe("Chân");
  expect((await read(plans + "/" + foreign.id)).status).toBe(404);
  await BodyAssessment.create({
    clientId, weekStartDateKey, revision: 2,
    draft: { measuredDateKey: dateKey, note: "Riêng tư" },
    published: { measuredDateKey: dateKey, note: "Đã chia sẻ", publishedAt: new Date() },
  });
  const body = data(await read(root + "/body-assessments"), bodyAssessmentsResponse);
  expect(body.items).toMatchObject([{ note: "Đã chia sẻ" }]);
  expect(JSON.stringify(body)).not.toContain("Riêng tư");
});

it("lịch dạy chỉ gồm buổi sắp tới của khách đang phụ trách, kể cả lịch cũ", async () => {
  const next = addDaysToDateKey(dateKey, 1);
  const startAt = getVietnamDayRangeUtc(next).start;
  const expiresAt = new Date(startAt.getTime() + 86_400_000);
  const base = {
    trainerId: f.trainer.id, clientId: f.user.id, clientName: f.user.email, expiresAt,
    dayOfWeek: getAppDayOfWeek(next), startTime: "08:00", endTime: "09:00", exerciseType: "Strength",
  };
  await TrainingSchedule.create([
    base, { ...base, occurrenceDateKey: next, startAt, endAt: expiresAt },
    { ...base, trainerId: other.id }, { ...base, status: "cancelled" }, { ...base, startAt: new Date(0) },
  ]);
  const page = data(await read(lessons), coachSchedulesResponse);
  expect(page.items.map(item => item.dateKey)).toEqual([null, next]);
  expect(JSON.stringify(page)).not.toContain("@");
  await f.endCoaching();
  expect(data(await read(lessons), coachSchedulesResponse).total).toBe(0);
});
