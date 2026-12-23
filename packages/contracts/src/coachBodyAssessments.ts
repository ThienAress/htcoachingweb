import { z } from "zod";
import { successEnvelope } from "./common.js";
import { habitCreateRequest } from "./habits.js";
import { bodyAssessmentsResponse } from "./progress.js";
import { todayParams } from "./today.js";
import { weeklyPeriodsResponse } from "./weeklyCheckins.js";
import { workoutParams } from "./workouts.js";

const clientId = workoutParams.shape.id;
const weekStartDateKey = todayParams.shape.dateKey;
const { segments } = bodyAssessmentsResponse.shape.data.shape.items.element.shape;
const { today, periods } = weeklyPeriodsResponse.shape.data.shape;
const command = z.strictObject({
  requestId: habitCreateRequest.shape.requestId, expectedRevision: z.int().nonnegative(),
});
/** Bản nháp được thiếu ngày đo, thiết bị và số đo. Mức tham chiếu "unspecified" là chưa xác định. */
const sheet = z.strictObject({
  measuredDateKey: todayParams.shape.dateKey.nullable(), deviceLabel: z.string().trim().max(120),
  referenceBasis: z.string().trim().min(1).max(120), note: z.string().trim().max(2000), segments,
});

export const coachAssessmentParams = z.strictObject({ clientId, weekStartDateKey });
export const coachAssessmentClientParams = z.strictObject({ clientId });
/** Bỏ trống thì máy chủ mở kỳ hiện tại. */
export const coachAssessmentQuery = z.strictObject({ weekStartDateKey: weekStartDateKey.optional() });
export const coachAssessmentSaveRequest = command.extend({ draft: sheet, reason: z.string().trim().max(500) });
export const coachAssessmentPublishRequest = command.extend({ confirmPartial: z.boolean() });

const week = z.strictObject({
  weekStartDateKey, revision: z.int().nonnegative(), draft: sheet.nullable(), published: sheet.nullable(),
});
export const coachAssessmentResponse = successEnvelope(week);
export const coachAssessmentReadResponse = successEnvelope(week.extend({ today, periods }));

export type CoachAssessmentSheet = z.infer<typeof sheet>;
export type CoachAssessment = z.infer<typeof week>;
export type CoachAssessmentRead = z.infer<typeof coachAssessmentReadResponse>["data"];
export type CoachAssessmentSaveRequest = z.infer<typeof coachAssessmentSaveRequest>;
export type CoachAssessmentPublishRequest = z.infer<typeof coachAssessmentPublishRequest>;
