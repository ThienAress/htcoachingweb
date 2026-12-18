import { z } from "zod";
import { successEnvelope } from "./common.js";
import { todayParams } from "./today.js";
import { journalDay } from "./journal.js";

const date = todayParams.shape.dateKey;
const nonnegative = z.number().nonnegative();
const count = z.int().nonnegative();
const amount = nonnegative.nullable();
const attendance = z.strictObject({
  numerator: count, denominator: count, percent: nonnegative.max(100).nullable(),
});
const personal = z.strictObject({ mealCompliance: attendance, habitCompliance: attendance });
const coached = personal.extend({
  scheduleAttendance: attendance, workoutCompletion: attendance, coachingCompletion: attendance,
});
const point = z.strictObject({ dateKey: date, periodStartDateKey: date, value: nonnegative });
const metric = z.strictObject({
  current: point.nullable(), delta: z.number().nullable(), series: z.array(point),
});
const average = z.strictObject({ average: amount, count });
const latest = z.strictObject({ latest: amount, latestDateKey: date.nullable(), count });
const observation = journalDay.shape.wellness.omit({ painArea: true }).extend({ dateKey: date });

export const progressQuery = z.strictObject({ days: z.enum(["7", "30", "90", "180"]) });
export const progress = z.strictObject({
  range: z.strictObject({
    days: z.literal([7, 30, 90, 180]), startDateKey: date, endDateKey: date,
  }),
  accessMode: journalDay.shape.accessMode,
  compliance: z.union([coached, personal]),
  bodyProgress: z.strictObject({
    weightKg: metric, waistCm: metric, hipCm: metric, abdomenCm: metric,
    waistHipRatio: metric, bodyFatPercent: metric, skeletalMusclePercent: metric,
  }),
  wellness: z.strictObject({
    sleepHours: average, waterMl: average, steps: average,
    energy: latest, hunger: latest, stress: latest, soreness: latest, pain: latest,
    daily: z.array(observation).max(180),
  }),
}).refine(data => (data.accessMode === "coaching") === ("scheduleAttendance" in data.compliance));
export const progressResponse = successEnvelope(progress);

export const assessmentQuery = z.strictObject({
  page: z.string().regex(/^(?:[1-9]\d{0,4}|100000)$/).optional(),
  limit: z.string().regex(/^(?:[1-9]\d?|100)$/).optional(),
});
const segment = z.strictObject({
  leanKg: amount, fatKg: amount, leanReferencePercent: amount, fatReferencePercent: amount,
});
const assessment = z.strictObject({
  weekStartDateKey: date, measuredDateKey: date, deviceLabel: z.string(),
  referenceBasis: z.string().nullable(), note: z.string(),
  segments: z.strictObject({
    leftArm: segment, rightArm: segment, trunk: segment, leftLeg: segment, rightLeg: segment,
  }),
});
export const bodyAssessmentsResponse = successEnvelope(z.strictObject({
  page: z.int().min(1).max(100000), limit: z.int().min(1).max(100), total: count,
  items: z.array(assessment).max(100),
}));

export type Progress = z.infer<typeof progress>;
export type ProgressDays = Progress["range"]["days"];
export type BodyAssessment = z.infer<typeof assessment>;
