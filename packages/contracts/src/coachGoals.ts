import { z } from "zod";
import { successEnvelope } from "./common.js";
import { habitCreateRequest, habitStatusRequest } from "./habits.js";
import { wellnessTargetResponse } from "./journal.js";
import { todayParams } from "./today.js";
import { workoutParams } from "./workouts.js";

const clientId = workoutParams.shape.id;
const dateKey = todayParams.shape.dateKey;
const { requestId, title, category, schedule } = habitCreateRequest.shape;
const note = z.string().trim().max(500);
export const coachGoalParams = z.strictObject({ clientId });

/** Cùng giới hạn với thẻ Chỉ số mục tiêu của HLV trên web. */
export const coachTargetRequest = z.strictObject({
  requestId, expectedVersion: z.int().nonnegative(), note,
  targets: z.strictObject({
    sleepHours: z.number().min(1).max(24),
    waterMl: z.int().min(250).max(20000),
    steps: z.int().min(100).max(200000),
  }),
});
export const coachTargetResponse = successEnvelope(
  wellnessTargetResponse.shape.data.unwrap().extend({ version: z.int().positive() }).nullable(),
);

/** Thói quen HLV giao áp dụng cho cả tuần chứa ngày này và luôn chia sẻ với khách, như trên web. */
export const coachHabitQuery = z.strictObject({ clientId, dateKey });
export const coachHabitRequest = coachHabitQuery.extend({
  requestId, title, description: note, category, daysOfWeek: schedule.shape.daysOfWeek,
});
export const coachHabitEditRequest = coachHabitRequest.omit({ clientId: true })
  .extend({ expectedVersion: habitStatusRequest.shape.expectedVersion });
export const coachHabitArchiveRequest = habitStatusRequest.omit({ status: true });

export type CoachTarget = z.infer<typeof coachTargetResponse>["data"];
export type CoachTargetRequest = z.infer<typeof coachTargetRequest>;
export type CoachHabitRequest = z.infer<typeof coachHabitRequest>;
export type CoachHabitEditRequest = z.infer<typeof coachHabitEditRequest>;
export type CoachHabitArchiveRequest = z.infer<typeof coachHabitArchiveRequest>;
