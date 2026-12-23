import CoachingDay from "../models/CoachingDay.js";
import { incrementMetric } from "../observability/metrics.js";
import { buildTrainerPlanUpdate, hasClientProgress } from "../utils/coachingPlan.js";
import { readAssignedClient } from "./coachClients.service.js";
import { removeCoachingDay } from "./coachingDay.service.js";
import { serializeCoachingPlanMedia } from "./coachingPrivateMedia.service.js";

const fail = (status, code) => Object.assign(new Error(), { status, code });
const forClient = (actor, clientId, run) => readAssignedClient(actor, { clientId }, {}, run);
// Web dùng ô `weight` cho thời gian nghỉ và coi giá trị cũ "Tạ vừa sức" là 60 giây.
const restOf = weight => !weight || weight === "Tạ vừa sức" ? "60s" : weight;

async function detail(day) {
  const { title, note, clientFeedbackText, clientStatus, exercises } = await serializeCoachingPlanMedia(day);
  return {
    dateKey: day.dateString, revision: day.__v ?? 0, title, note: note || "", completed: clientStatus === "completed",
    feedback: clientFeedbackText || "",
    exercises: exercises.map(item => ({
      id: String(item._id), name: item.name, sets: item.sets ?? 0, reps: item.reps || "", rest: restOf(item.weight),
      videoUrl: item.videoUrl || "", videoUrl2: item.videoUrl2 || "", completed: Boolean(item.completed),
      feedback: item.clientFeedbackNote || "",
      feedbackVideoUrl: item.clientFeedbackVideo?.startsWith("https://") ? item.clientFeedbackVideo : null,
    })),
  };
}

/** Mỗi khách mỗi ngày chỉ có một buổi. Buổi do HLV khác giao thì không đọc và không ghi đè. */
async function ownDay(actor, { clientId, dateKey }) {
  const day = await CoachingDay.findOne({ userId: clientId, dateString: dateKey });
  if (day && String(day.trainerId) !== String(actor.id)) throw fail(409, "ONLINE_WORKOUT_TAKEN");
  return day;
}

export const listOnlineWorkouts = (actor, { clientId, page = 1, limit = 20 }) => forClient(actor, clientId, async () => {
  const filter = { userId: clientId, trainerId: actor.id };
  const [days, total] = await Promise.all([
    CoachingDay.find(filter).select("dateString title clientStatus exercises.completed")
      .sort({ date: -1, _id: -1 }).skip((page - 1) * limit).limit(Number(limit)).lean(),
    CoachingDay.countDocuments(filter),
  ]);
  return {
    page: Number(page), limit: Number(limit), total,
    items: days.map(({ dateString, title, clientStatus, exercises = [] }) => ({
      dateKey: dateString, title, completed: clientStatus === "completed", exerciseCount: exercises.length,
      completedCount: exercises.filter(item => item.completed).length,
    })),
  };
});

export const readOnlineWorkout = (actor, params) => forClient(actor, params.clientId, async () => {
  const day = await ownDay(actor, params);
  return day && detail(day);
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
    const saved = day ? await day.set(update).save()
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
