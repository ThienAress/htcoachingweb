import { z } from "zod";
import { successEnvelope } from "./common.js";
import { mealPageQuery } from "./meals.js";
import { todayParams } from "./today.js";
import { exerciseDetailResponse, workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const { dateKey } = todayParams.shape;
const media = exerciseDetailResponse.shape.data.shape.videoUrl;
const count = z.int().nonnegative();
const text = (max: number) => z.string().trim().max(max);
/** Cùng luật với web: để trống, tệp đã tải lên máy chủ hoặc đường dẫn http(s). */
export const onlineVideoUrl = text(2048).regex(/^(?:$|\/uploads\/|https?:\/\/[^\s]+$)/i);

/** Bài tập trực tuyến là trang Coach Online của web: mỗi khách mỗi ngày một buổi, lưu là khách thấy ngay. */
export const coachOnlineWorkoutParams = z.strictObject({ clientId: id, dateKey });
export const coachOnlineWorkoutQuery = mealPageQuery.extend({ clientId: id });

export const onlineWorkoutSummary = z.strictObject({
  dateKey, title: z.string(), completed: z.boolean(), exerciseCount: count, completedCount: count,
});
/** `feedbackVideoUrl` là đường dẫn ký tạm, hết hạn sau vài phút nên đọc lại ngay trước khi mở. */
export const onlineWorkoutExercise = z.strictObject({
  id, name: z.string(), sets: z.number(), reps: z.string(), rest: z.string(), videoUrl: z.string(), videoUrl2: z.string(),
  completed: z.boolean(), feedback: z.string(), feedbackVideoUrl: media,
});
const workout = z.strictObject({
  dateKey, revision: count, title: z.string(), note: z.string(), completed: z.boolean(), feedback: z.string(),
  exercises: z.array(onlineWorkoutExercise),
});
export const coachOnlineWorkoutsResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: z.int().min(1).max(50), total: count, items: z.array(onlineWorkoutSummary).max(50),
}));
export const coachOnlineWorkoutResponse = successEnvelope(workout.nullable());
/** Video mẫu HLV tải lên. Ai có đường dẫn đều mở được, như video mẫu tải trên web. */
export const coachDemoVideoResponse = successEnvelope(z.strictObject({ url: z.url({ protocol: /^https$/ }) }));
export const coachOnlineWorkoutRemovedResponse = successEnvelope(z.strictObject({ dateKey }));

/** `revision` là bản HLV đang xem, bỏ trống (null) khi ngày đó chưa có buổi nào. Bài mới thêm có `id` là null. */
export const coachOnlineWorkoutRequest = z.strictObject({
  revision: count.nullable(), title: text(160).min(1), note: text(5000),
  exercises: z.array(z.strictObject({
    id: id.nullable(), name: text(160).min(1), sets: z.int().min(1).max(20), reps: text(50), rest: text(50),
    videoUrl: onlineVideoUrl, videoUrl2: onlineVideoUrl,
  })).min(1).max(50).refine(items => {
    const ids = items.flatMap(item => item.id ?? []);
    return new Set(ids).size === ids.length;
  }),
});

export type CoachOnlineWorkoutSummary = z.infer<typeof onlineWorkoutSummary>;
export type CoachOnlineWorkout = z.infer<typeof workout>;
export type CoachOnlineWorkoutRequest = z.infer<typeof coachOnlineWorkoutRequest>;
