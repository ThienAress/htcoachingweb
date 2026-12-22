import { z } from "zod";
import { successEnvelope } from "./common.js";
import { todayParams } from "./today.js";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const day = todayParams.shape.dateKey;
const schedule = z.strictObject({
  daysOfWeek: z.array(z.int().min(0).max(6)).min(1).max(7)
    .refine(days => new Set(days).size === days.length),
  startDateKey: day,
  endDateKey: day.nullable().optional(),
}).refine(value => !value.endDateKey || value.startDateKey <= value.endDateKey);
const category = z.enum(["nutrition", "movement", "recovery", "mindset", "other"]);
const visibility = z.enum(["private", "shared"]);
const status = z.enum(["active", "paused", "archived"]);
const expectedVersion = z.int().positive();
const requestId = z.uuidv4();
const title = z.string().max(100).regex(/\S/);
const description = z.string().max(500);

export const habitParams = z.strictObject({ id });
export const habitMark = z.strictObject({ habitId: id, status: z.enum(["completed", "skipped"]) });
export const habitCreateRequest = z.strictObject({
  requestId, title, description: description.optional(), category, schedule, visibility: visibility.optional(),
});
export const habitUpdateRequest = habitCreateRequest.extend({ expectedVersion });
export const habitStatusRequest = z.strictObject({ requestId, expectedVersion, status });

const habit = z.strictObject({
  id, title, description, category, schedule, visibility, status,
  version: expectedVersion, createdByRole: z.enum(["trainer", "user"]),
});
const dailyHabit = habit.extend({
  scheduledToday: z.boolean(),
  currentStreak: z.int().nonnegative(),
  completion: habitMark.shape.status.nullable(),
});
export const habitResponse = successEnvelope(habit);
export const habitListResponse = successEnvelope(z.strictObject({
  dateKey: day, items: z.array(dailyHabit),
}));

export type HabitCreateRequest = z.infer<typeof habitCreateRequest>;
export type HabitUpdateRequest = z.infer<typeof habitUpdateRequest>;
export type HabitStatusRequest = z.infer<typeof habitStatusRequest>;
export type DailyHabit = z.infer<typeof dailyHabit>;
export type HabitMark = z.infer<typeof habitMark>;
