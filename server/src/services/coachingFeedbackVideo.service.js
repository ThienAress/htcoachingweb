import mongoose from "mongoose";
import CoachingDay from "../models/CoachingDay.js";
import { incrementMetric } from "../observability/metrics.js";
import { safeLog } from "../utils/safeLogger.js";
import { enqueueAccountDeletionMedia } from "./accountDeletionMedia.service.js";
import {
  collectCoachingMediaDeletionInventory, createPrivateCoachingMedia, deletePrivateCoachingMedia, getPrivateCoachingMediaUrl,
} from "./coachingPrivateMedia.service.js";

export const updateClientStatus = plan => {
  const allCompleted = plan.exercises.length > 0 && plan.exercises.every(exercise => exercise.completed);
  plan.clientStatus = allCompleted ? "completed" : "pending";
};

/** Đổi video của một bài và ghi việc xóa video cũ trong cùng giao dịch. */
async function writeFeedbackVideo({ planId, userId, exerciseId }, media, session) {
  const plan = await CoachingDay.findOne({ _id: planId, userId, "exercises._id": exerciseId }).session(session);
  const exercise = plan?.exercises.id(exerciseId);
  if (!plan || !exercise) {
    throw Object.assign(new Error("Không tìm thấy bài tập thuộc giáo án của bạn"), { status: 404, code: "ONLINE_WORKOUT_EXERCISE_GONE" });
  }
  const previousMedia = exercise.clientFeedbackVideo;
  exercise.clientFeedbackVideo = media || "";
  exercise.completed = Boolean(media);
  updateClientStatus(plan);
  await plan.save({ session });
  if (previousMedia) {
    const { assets } = collectCoachingMediaDeletionInventory({ clientFeedbackVideo: previousMedia, exercises: [] });
    await enqueueAccountDeletionMedia({ targetUserId: plan.userId, assets, session });
  }
  return plan;
}

async function inTransaction(run) {
  const session = await mongoose.startSession();
  try {
    let result = null;
    await session.withTransaction(async () => { result = await run(session); });
    return result;
  } finally {
    await session.endSession();
  }
}

/** `target` gồm planId, userId và exerciseId đã kiểm quyền. Lưu không được thì xóa luôn tệp vừa tải lên. */
export async function saveFeedbackVideo(target, file) {
  let uploadedMedia = null;
  try {
    uploadedMedia = createPrivateCoachingMedia(file);
    const url = await getPrivateCoachingMediaUrl(uploadedMedia);
    const plan = await inTransaction(session => writeFeedbackVideo(target, uploadedMedia, session));
    return { plan, url };
  } catch (error) {
    if (uploadedMedia) {
      try {
        await deletePrivateCoachingMedia(uploadedMedia);
      } catch (cleanupError) {
        incrementMetric("coaching.cleanup_failures");
        safeLog.error("coaching.new_feedback_cleanup_failed", cleanupError);
      }
    }
    throw error;
  }
}

export const removeFeedbackVideo = target => inTransaction(session => writeFeedbackVideo(target, null, session));
