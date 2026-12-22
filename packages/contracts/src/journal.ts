import { z } from "zod";
import { successEnvelope } from "./common.js";
import { habitMark } from "./habits.js";
import { todayParams } from "./today.js";

const rating = z.int().min(1).max(10).nullable();
const measurements = {
  sleepHours: z.number().min(0).max(24),
  waterMl: z.int().min(0).max(20000),
  steps: z.int().min(0).max(200000),
};
const wellness = z.strictObject({
  sleepHours: measurements.sleepHours.nullable(),
  waterMl: measurements.waterMl.nullable(),
  steps: measurements.steps.nullable(),
  energy: rating, hunger: rating, stress: rating, soreness: rating,
  pain: z.int().min(0).max(10).nullable(),
  painArea: z.string().max(120),
});
const shared = z.string().max(2000);
const nonEmpty = (value: object) => Object.keys(value).length > 0;
const patch = z.strictObject({
  wellness: wellness.partial().refine(nonEmpty).optional(),
  notes: z.strictObject({ shared }).optional(),
  habitCompletions: z.array(habitMark).min(1).max(20)
    .refine(items => new Set(items.map(item => item.habitId.toLowerCase())).size === items.length).optional(),
}).refine(nonEmpty);
const command = { requestId: z.uuidv4(), expectedRevision: z.int().nonnegative() };
export const journalSaveRequest = z.strictObject({ ...command, patch });
export const journalSubmitRequest = z.strictObject({ ...command, patch: patch.optional() });
export const journalCorrectionRequest = journalSaveRequest.extend({ reason: z.string().max(500).optional() })
  .refine(value => !value.patch.habitCompletions || (value.reason?.trim().length ?? 0) >= 3);

export const journalDay = z.strictObject({
  dateKey: todayParams.shape.dateKey,
  accessMode: z.enum(["coaching", "self_managed"]),
  journalId: z.string().regex(/^[a-f0-9]{24}$/i).nullable(),
  revision: z.int().nonnegative(),
  status: z.enum(["draft", "submitted"]),
  correctionCount: z.int().min(0).max(1),
  canEdit: z.boolean(),
  canManageHabits: z.boolean(),
  wellness,
  sharedNote: shared.nullable(),
});
const timelineEvent = z.strictObject({
  id: z.string(), label: z.string(), at: z.iso.datetime(),
  actorRole: z.enum(["user", "trainer", "admin"]).nullable(),
});
export const journalDayResponse = successEnvelope(journalDay);
export const journalTimelineResponse = successEnvelope(z.array(timelineEvent).max(8));
export const wellnessTargetResponse = successEnvelope(z.strictObject({
  targets: z.strictObject(measurements), note: z.string().max(500),
}).nullable());

export type JournalDay = z.infer<typeof journalDay>;
export type JournalSaveRequest = z.infer<typeof journalSaveRequest>;
export type JournalSubmitRequest = z.infer<typeof journalSubmitRequest>;
export type JournalCorrectionRequest = z.infer<typeof journalCorrectionRequest>;
export type WellnessTarget = z.infer<typeof wellnessTargetResponse>["data"];
export type JournalEvent = z.infer<typeof timelineEvent>;
