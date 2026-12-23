import CoachingDay from "../models/CoachingDay.js";
import { removeFeedbackVideo, saveFeedbackVideo } from "./coachingFeedbackVideo.service.js";
import { serializeCoachingPlanMedia } from "./coachingPrivateMedia.service.js";
import { onlineExercise, onlineWorkoutPage } from "./onlineWorkoutDay.service.js";

const gone = () => Object.assign(new Error(), { status: 404, code: "ONLINE_WORKOUT_EXERCISE_GONE" });
const mine = (userId, { dateKey, exerciseId }) => ({ userId, dateString: dateKey, "exercises._id": exerciseId });

export const listMyOnlineWorkouts = (userId, paging) => onlineWorkoutPage({ userId }, paging);

/** Trả về null khi ngày đó chưa có bài. Bài không có video riêng thì dùng video chung của buổi, như web. */
export async function readMyOnlineWorkout(userId, { dateKey }) {
  const day = await CoachingDay.findOne({ userId, dateString: dateKey }).populate("trainerId", "name").lean();
  if (!day) return null;
  const { exercises } = await serializeCoachingPlanMedia(day);
  return {
    id: String(day._id), dateKey, title: day.title, note: day.note || "", coachName: day.trainerId?.name || "",
    completed: day.clientStatus === "completed",
    exercises: exercises.map(item => onlineExercise({ ...item, videoUrl: item.videoUrl || day.videoUrl })),
  };
}

async function saved(userId, params) {
  const day = await readMyOnlineWorkout(userId, params);
  if (!day) throw gone();
  return day;
}

/** Tăng `__v` để HLV đang sửa cùng ngày không ghi đè cảm nhận vừa lưu. */
export async function saveExerciseNote(userId, params, note) {
  const { matchedCount } = await CoachingDay.updateOne(mine(userId, params), {
    $set: { "exercises.$.clientFeedbackNote": note }, $inc: { __v: 1 },
  });
  if (!matchedCount) throw gone();
  return saved(userId, params);
}

async function ownExercise(userId, params) {
  const plan = await CoachingDay.exists(mine(userId, params));
  if (!plan) throw gone();
  return { planId: plan._id, userId, exerciseId: params.exerciseId };
}

/** Kiểm bài đúng của khách rồi mới gọi `receive` để nhận tệp, nên không tải hộ tệp cho bài của người khác. */
export async function saveExerciseVideo(userId, params, receive) {
  const target = await ownExercise(userId, params);
  await saveFeedbackVideo(target, await receive());
  return saved(userId, params);
}

/** Gỡ lại lần nữa vẫn thành công, để bấm lại sau khi mất mạng không thành lỗi. */
export async function removeExerciseVideo(userId, params) {
  await removeFeedbackVideo(await ownExercise(userId, params));
  return saved(userId, params);
}
