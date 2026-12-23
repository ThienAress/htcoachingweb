import { z } from "zod";
import { successEnvelope } from "./common.js";
import { coachMealResponse } from "./coachMeals.js";
import { mealPhotoParams } from "./mealPhotos.js";
import { habitCreateRequest, habitMark } from "./habits.js";
import { journalDay, wellnessTargetResponse } from "./journal.js";
import { progress, progressQuery } from "./progress.js";
import { todayParams } from "./today.js";
import { weeklyMeasurements } from "./weeklyCheckins.js";
import { bookingCancelRequest, bookingRequest, workoutParams } from "./workouts.js";

const id = workoutParams.shape.id;
const dateKey = todayParams.shape.dateKey;
export const coachClientParams = z.strictObject({ clientId: id });
export const coachClientPhotoParams = coachClientParams.extend(mealPhotoParams.shape);
export const coachClientWorkoutParams = coachClientParams.extend({ planId: id });
export const coachClientQuery = progressQuery.extend({ dateKey });
export const coachClientAttentionQuery = z.strictObject({ dateKey });
/** Cảm nhận ở mức cao trong bảy ngày tính tới ngày đang xem. `dateKey` là lần gần nhất, `count` là số ngày. */
export const coachClientAttentionResponse = successEnvelope(z.array(z.strictObject({
  code: z.enum(["stress_high", "soreness_high", "pain_high"]), dateKey, count: z.int().min(1).max(7),
})).max(3));
const client = z.strictObject({ id, name: z.string().min(1) });
export const coachClientsResponse = successEnvelope(z.array(client.extend({ sessions: z.int().positive() })).max(1000));

// Cùng tám chỉ số với phần Nhật ký của HLV trên web.
export const coachClientJournal = z.strictObject({
  wellness: journalDay.shape.wellness.omit({ painArea: true }),
  sharedNote: z.string(),
});
const meal = coachMealResponse.shape.data.pick({ id: true, entries: true, dailyTotals: true, target: true });
const habit = z.strictObject({
  title: z.string(), description: z.string(), createdByRole: z.enum(["trainer", "user"]),
  status: z.enum(["active", "paused"]), schedule: habitCreateRequest.shape.schedule,
  currentStreak: z.int().nonnegative(), scheduledToday: z.boolean(),
  completion: habitMark.shape.status.nullable(),
});
const coachingDay = z.strictObject({
  title: z.string(), note: z.string(), completed: z.boolean(), feedback: z.string(),
  exercises: z.array(z.strictObject({
    name: z.string(), sets: z.number(), reps: z.string(), weight: z.string(),
    completed: z.boolean(), feedback: z.string(),
  })),
});
export const coachClientResponse = successEnvelope(z.strictObject({
  client, dateKey,
  journal: coachClientJournal.nullable(), nutrition: meal.nullable(),
  target: wellnessTargetResponse.shape.data, habits: z.array(habit),
  progress, weekly: z.strictObject({
    weekStartDateKey: dateKey, status: z.enum(["submitted", "reviewed"]), body: weeklyMeasurements,
  }).nullable(),
  coachingDay: coachingDay.nullable(),
}));

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const lesson = z.strictObject({
  id, client, dateKey: dateKey.nullable(), dayOfWeek: z.int().min(0).max(6),
  startTime: time, endTime: time, exerciseType: z.string(), notes: z.string(),
  revision: z.int().nonnegative(),
});
export const coachSchedulesResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: z.int().min(1).max(50),
  total: z.int().nonnegative(), items: z.array(lesson).max(50),
}));
/** Như form lịch tập của HLV trên web. Khách tự đặt thì dùng bookingRequest. */
export const coachScheduleRequest = bookingRequest.extend({
  clientId: id, exerciseType: z.string().trim().min(1).max(50),
});
export const coachScheduleEditRequest = coachScheduleRequest.extend({ revision: bookingCancelRequest.shape.revision });
export type CoachScheduleRequest = z.infer<typeof coachScheduleRequest>;
export type CoachScheduleEditRequest = z.infer<typeof coachScheduleEditRequest>;
export type CoachClientAttention = z.infer<typeof coachClientAttentionResponse>["data"][number];
export type CoachClient = z.infer<typeof coachClientsResponse>["data"][number];
export type CoachClientOverview = z.infer<typeof coachClientResponse>["data"];
export type CoachLesson = z.infer<typeof lesson>;
