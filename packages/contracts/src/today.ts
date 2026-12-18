import { z } from "zod";
import { successEnvelope } from "./common.js";

const dateKey = z.iso.date().refine(value => Number(value.slice(0, 4)) >= 100);
const accessMode = z.enum(["coaching", "self_managed", "blocked"]);
const percent = z.int().min(0).max(100);
const progress = z.strictObject({ percent: percent.nullable() });
const schedule = z.strictObject({
  startTime: z.string(),
  endTime: z.string(),
  exerciseType: z.string(),
  notes: z.string(),
});

export const todayParams = z.strictObject({ dateKey });
export const today = z.strictObject({
  dateKey,
  timeZone: z.literal("Asia/Ho_Chi_Minh"),
  accessMode,
  eligibility: z.strictObject({
    status: z.enum(["never_coached", "pending", "active", "inactive", "assignment_required"]),
  }),
  capabilities: z.strictObject({ canViewSources: z.boolean() }),
  summary: z.strictObject({
    completionPercent: percent,
    dayStatus: z.enum(["not_started", "in_progress", "completed", "submitted", "rest_day", "unavailable"]),
    moduleProgress: z.strictObject({ training: progress, nutrition: progress, journal: progress }),
  }),
  nextSchedule: schedule.nullable(),
  partialErrors: z.array(z.enum(["schedule", "coaching", "workout", "attendance", "journal"])),
});

export const promptEligibility = z.strictObject({
  eligible: z.boolean(),
  accessMode,
  hasActiveCustomerPlan: z.boolean(),
  hasCoaching: z.boolean(),
  hasSelfAssessmentHistory: z.boolean(),
});
export const todayResponse = successEnvelope(today);
export const promptEligibilityResponse = successEnvelope(promptEligibility);
export type Today = z.infer<typeof today>;
export type PromptEligibility = z.infer<typeof promptEligibility>;
