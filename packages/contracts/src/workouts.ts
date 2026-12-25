import { z } from "zod";
import { successEnvelope } from "./common.js";
import { mealPageQuery, mealSearchQuery } from "./meals.js";
import { todayParams } from "./today.js";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const dateKey = todayParams.shape.dateKey;
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const slot = z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/);
const media = z.string().regex(/^https:\/\/[^\s]+$/i).nullable();
const rating = z.int().min(1).max(5).nullable();
const assessment = z.enum(["", "pass", "fail"]);
const page = {
  page: z.int().positive(), limit: z.int().min(1).max(50), total: z.int().nonnegative(),
};
export const workoutParams = z.strictObject({ id });
export const workoutPlanQuery = mealPageQuery;
export const workoutPlanSummary = z.strictObject({
  id, title: z.string(), dateKey, status: z.enum(["published", "completed"]),
  trainerName: z.string(), exerciseCount: z.int().nonnegative(),
});
const entry = z.strictObject({
  name: z.string(), sets: z.string(), reps: z.string(), tempo: z.string(), duration: z.string(),
  rpe: z.string().optional(), rir: z.string().optional(), coachingTips: z.string(), maxWeight: z.string(),
  assessment, setsAssessment: assessment, repsAssessment: assessment, tempoAssessment: assessment,
  failReason: z.string(), exerciseId: id.nullable(),
});
export const workoutPlanDetail = workoutPlanSummary.extend({
  trainerNote: z.string(), overallAssessment: z.string(),
  sections: z.array(z.strictObject({ name: z.string(), exercises: z.array(entry) })),
});
export const workoutPlanListResponse = successEnvelope(z.strictObject({
  ...page, items: z.array(workoutPlanSummary).max(50),
}));
export const workoutPlanResponse = successEnvelope(workoutPlanDetail);

export const exerciseEquipment = z.enum(["dumbbell", "barbell", "kettlebell", "band", "cable", "machine", "bodyweight"]);
export const exerciseQuery = mealSearchQuery.extend({
  view: z.literal("library").optional(),
  muscleGroup: z.string().min(1).max(100).optional(), equipment: exerciseEquipment.optional(),
  technicalDifficultyRating: z.enum(["1", "2", "3", "4", "5", "unrated"]).optional(),
});
const exercise = z.strictObject({
  id, name: z.string(), muscleGroup: z.string(), imageUrl: media, technicalDifficultyRating: rating,
});
export const exerciseListResponse = successEnvelope(z.strictObject({
  ...page, muscleGroups: z.array(z.string()),
  items: z.array(exercise.extend({ preview: z.string().max(240).optional() })).max(50),
}));
export const exerciseDetailResponse = successEnvelope(exercise.extend({
  description: z.string(), videoUrl: media,
  instructions: z.array(z.strictObject({ title: z.string(), description: z.string() })),
}));

export const trainingWeekQuery = z.strictObject({ dateKey });
export const busyTimesQuery = z.strictObject({ occurrenceDateKey: dateKey });
export const busyTimesResponse = successEnvelope(z.array(z.strictObject({ startTime: time, endTime: time })).max(96));
/** Khách tự đặt buổi 60 phút. Dài hay ngắn hơn do HLV chỉnh. */
export const selfBookingMinutes = 60;
export const bookingRequest = z.strictObject({
  clientRequestId: z.uuidv4(), occurrenceDateKey: dateKey, startTime: slot, endTime: slot,
  notes: z.string().max(200).optional(),
});
export const bookingCancelRequest = z.strictObject({ clientRequestId: z.uuidv4(), revision: z.int().nonnegative() });
export const bookingEditRequest = bookingRequest.extend({ revision: bookingCancelRequest.shape.revision });
const booking = z.strictObject({
  id, occurrenceDateKey: dateKey, startTime: time, endTime: time, trainerName: z.string(),
  exerciseType: z.string(), notes: z.string(), status: z.enum(["scheduled", "completed"]),
  revision: z.int().nonnegative(), lastEditAt: z.iso.datetime().nullable(), canEdit: z.boolean(), canCancel: z.boolean(),
});
export const trainingWeekResponse = successEnvelope(z.strictObject({
  startDateKey: dateKey, trainerName: z.string().nullable(), items: z.array(booking).max(100),
}));
export const bookingResponse = successEnvelope(z.strictObject({
  id, occurrenceDateKey: dateKey, idempotentReplay: z.boolean(),
}));

export type WorkoutPlan = z.infer<typeof workoutPlanDetail>;
export type ExerciseQuery = z.infer<typeof exerciseQuery>;
export type ExerciseDetail = z.infer<typeof exerciseDetailResponse>["data"];
export type TrainingBooking = z.infer<typeof booking>;
export type BookingRequest = z.infer<typeof bookingRequest>;
export type BookingEditRequest = z.infer<typeof bookingEditRequest>;
export type BookingCancelRequest = z.infer<typeof bookingCancelRequest>;
