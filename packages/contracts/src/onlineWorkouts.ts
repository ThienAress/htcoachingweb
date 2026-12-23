import { z } from "zod";
import { successEnvelope } from "./common.js";
import { onlineWorkoutExercise, onlineWorkoutSummary } from "./coachOnlineWorkouts.js";
import { mealPageQuery } from "./meals.js";
import { todayParams } from "./today.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const { dateKey } = todayParams.shape;
const count = z.int().nonnegative();

/** Phía khách của bài tập trực tuyến: trang "Coach Online" trên web. */
export const onlineWorkoutParams = z.strictObject({ dateKey });
export const onlineWorkoutExerciseParams = z.strictObject({ dateKey, exerciseId: id });
export const onlineWorkoutQuery = mealPageQuery;
export const onlineWorkoutNoteRequest = z.strictObject({ note: z.string().trim().max(2000) });

/** `id` dùng để mở phần trao đổi của ngày đó. */
const day = z.strictObject({
  id, dateKey, title: z.string(), note: z.string(), coachName: z.string(), completed: z.boolean(),
  exercises: z.array(onlineWorkoutExercise),
});
export const onlineWorkoutsResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: z.int().min(1).max(50), total: count, items: z.array(onlineWorkoutSummary).max(50),
}));
export const onlineWorkoutResponse = successEnvelope(day.nullable());
export const onlineWorkoutSavedResponse = successEnvelope(day);

export type OnlineWorkoutSummary = z.infer<typeof onlineWorkoutSummary>;
export type OnlineWorkout = z.infer<typeof day>;
