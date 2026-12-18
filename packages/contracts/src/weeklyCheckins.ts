import { z } from "zod";
import { successEnvelope } from "./common.js";
import { todayParams } from "./today.js";

const day = todayParams.shape.dateKey;
const accessMode = z.enum(["coaching", "self_managed"]);
const circumference = z.number().min(30).max(300).nullable();
const composition = z.number().min(1).max(80).nullable();
export const weeklyMeasurements = z.strictObject({
  weightKg: z.number().min(30).max(350).nullable(),
  waistCm: circumference, hipCm: circumference, abdomenCm: circumference,
  bodyFatPercent: composition, skeletalMusclePercent: composition,
});
export const weeklyParams = z.strictObject({ weekStartDateKey: day });
export const weeklyHistoryQuery = z.strictObject({
  page: z.string().regex(/^[1-9]\d{0,6}$/).optional(),
  limit: z.string().regex(/^(?:[1-9]|[1-4]\d|50)$/).optional(),
});
export const weeklySubmitRequest = z.strictObject({
  requestId: z.uuidv4(), expectedRevision: z.int().nonnegative(),
});
export const weeklySaveRequest = weeklySubmitRequest.extend({
  patch: z.strictObject({
    body: weeklyMeasurements.partial().refine(value => Object.keys(value).length > 0),
  }),
});
export const weeklyCorrectionRequest = weeklySaveRequest.extend({
  reason: z.string().min(3).max(500).refine(value => value.trim().length >= 3),
});

const period = z.strictObject({
  index: z.int().positive(), startDateKey: day, rangeStartDateKey: day, endDateKey: day,
});
export const weeklyPeriodsResponse = successEnvelope(z.strictObject({
  today: day, accessMode, periods: z.array(period).min(1),
}));
export const weeklyCheckin = z.strictObject({
  accessMode,
  weekStartDateKey: day,
  writeMode: z.enum(["current", "historical", "closed"]),
  checkinId: z.string().regex(/^[a-f0-9]{24}$/i).nullable(),
  status: z.enum(["draft", "submitted", "reviewed"]),
  body: weeklyMeasurements,
  trainerReview: z.strictObject({
    message: z.string(), rating: z.int().min(1).max(10).nullable(),
  }).nullable(),
  revision: z.int().nonnegative(),
  correctionCount: z.int().min(0).max(1),
});
export const weeklyCheckinResponse = successEnvelope(weeklyCheckin);
const change = z.strictObject({
  field: weeklyMeasurements.keyof(), before: z.number().nullable(), after: z.number().nullable(),
});
const historyEntry = z.strictObject({
  action: z.enum(["create", "update", "submit", "correction", "review"]),
  changedAt: z.iso.datetime(), reason: z.string(), changes: z.array(change),
});
export const weeklyHistoryResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: z.int().min(1).max(50),
  total: z.int().nonnegative(), items: z.array(historyEntry).max(50),
}));

export type WeeklyCheckin = z.infer<typeof weeklyCheckin>;
export type WeeklyPeriod = z.infer<typeof period>;
export type WeeklyHistoryEntry = z.infer<typeof historyEntry>;
export type WeeklyMeasurements = z.infer<typeof weeklyMeasurements>;
export type WeeklySaveRequest = z.infer<typeof weeklySaveRequest>;
export type WeeklySubmitRequest = z.infer<typeof weeklySubmitRequest>;
export type WeeklyCorrectionRequest = z.infer<typeof weeklyCorrectionRequest>;
