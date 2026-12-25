import CoachingDay from "../models/CoachingDay.js";
import { incrementMetric } from "../observability/metrics.js";
import { buildTrainerPlanUpdate, hasClientProgress } from "../utils/coachingPlan.js";
import { readAssignedClient } from "./coachClients.service.js";
import { removeCoachingDay } from "./coachingDay.service.js";
import { updateClientStatus } from "./coachingFeedbackVideo.service.js";
import { serializeCoachingPlanMedia } from "./coachingPrivateMedia.service.js";
import { onlineExercise, onlineWorkoutPage, restOf } from "./onlineWorkoutDay.service.js";

const fail = (status, code) => Object.assign(new Error(), { status, code });
const forClient = (actor, clientId, run) => readAssignedClient(actor, { clientId }, {}, run);

async function detail(day) {
  const { title, note, clientFeedbackText, clientStatus, exercises } = await serializeCoachingPlanMedia(day);
  return {
    dateKey: day.dateString, revision: day.__v ?? 0, title, note: note || "", completed: clientStatus === "completed",
    feedback: clientFeedbackText || "", exercises: exercises.map(onlineExercise),
  };
}

/** Mỗi khách mỗi ngày chỉ có một buổi. Buổi do HLV khác giao thì không đọc và không ghi đè. */
async function ownDay(actor, { clientId, dateKey }) {
  const day = await CoachingDay.findOne({ userId: clientId, dateString: dateKey });
  if (day && String(day.trainerId) !== String(actor.id)) throw fail(409, "ONLINE_WORKOUT_TAKEN");
  return day;
}

export const listOnlineWorkouts = (actor, { clientId, ...paging }) => forClient(actor, clientId, () =>
  onlineWorkoutPage({ userId: clientId, trainerId: actor.id }, paging));

export const readOnlineWorkout = (actor, params) => forClient(actor, params.clientId, async () => {
  const day = await ownDay(actor, params);
  return day && detail(day);
});

/** Buổi đã giao, dùng cho phần trao đổi. Ngày chưa có bài hoặc vừa bị xóa thì không có gì để trao đổi. */
export const assignedOnlineWorkout = (actor, params) => forClient(actor, params.clientId, async () => {
  const day = await ownDay(actor, params);
  if (!day) throw fail(404, "ONLINE_WORKOUT_NOT_FOUND");
  return day;
});

const content = ({ title, note, exercises }) => JSON.stringify([title, note, exercises.map(item =>
  [item.name, item.sets, item.reps, restOf(item.rest), item.videoUrl, item.videoUrl2])]);

function changed() {
  incrementMetric("coaching.revision_conflicts");
  return fail(409, "ONLINE_WORKOUT_CHANGED");
}

/** Cùng bộ kiểm nội dung với web. Video tổng quan cũ của ngày không có trên form nên giữ nguyên. */
function trainerUpdate(dateKey, { title, note, exercises }, current = []) {
  const kept = new Set(exercises.map(item => item.id?.toLowerCase()));
  if (current.some(item => !kept.has(String(item._id)) && hasClientProgress(item))) throw fail(422, "ONLINE_WORKOUT_EXERCISE_USED");
  try {
    const { videoUrl: _overview, ...update } = buildTrainerPlanUpdate({
      dateString: dateKey, title, note,
      exercises: exercises.map(({ id, rest, ...item }) => ({ ...item, _id: id?.toLowerCase(), weight: rest })),
    }, current);
    return update;
  } catch {
    throw fail(400, "INVALID_ONLINE_WORKOUT");
  }
}

export const saveOnlineWorkout = (actor, params, { revision, ...input }) => forClient(actor, params.clientId, async () => {
  const day = await ownDay(actor, params);
  if ((day?.__v ?? null) !== revision) {
    // Bấm lại sau khi mất mạng: lần trước đã lưu đúng nội dung này thì trả luôn bản đã lưu.
    const saved = day && await detail(day);
    if (saved && content(saved) === content(input)) return { data: saved };
    throw changed();
  }
  const update = trainerUpdate(params.dateKey, input, day?.exercises);
  try {
    if (day) updateClientStatus(day.set(update));
    const saved = day ? await day.save()
      : await CoachingDay.create({ ...update, userId: params.clientId, trainerId: actor.id });
    return { data: await detail(saved), created: !day };
  } catch (error) {
    // Web hoặc khách vừa lưu cùng lúc, hoặc hai máy cùng tạo một ngày.
    throw error.name === "VersionError" || error.code === 11000 ? changed() : error;
  }
});

/** Xóa lại lần nữa vẫn báo thành công, để bấm lại sau khi mất mạng không thành lỗi. */
export const removeOnlineWorkout = (actor, { clientId, dateKey }) => forClient(actor, clientId, async () => {
  await removeCoachingDay({ userId: clientId, dateString: dateKey, trainerId: actor.id });
  return { dateKey };
});
