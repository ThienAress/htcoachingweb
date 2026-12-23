import { createHash } from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import WorkoutPlan from "../models/WorkoutPlan.js";
import { getVietnamDateKey } from "../utils/dateKey.js";
import { escapeRegex } from "../utils/escapeRegex.js";
import { coachClientName } from "./coachMealFeed.service.js";
import { deleteCoachingCommentsForTargets } from "./coachingCommentPrivacy.service.js";
import { workoutDetail } from "./customerWorkout.service.js";
import { isWorkoutPlanRelationshipError, resolveWorkoutPlanRelationship } from "./workoutPlanRelationship.service.js";

const exerciseFields = ["name", "sets", "reps", "tempo", "duration", "coachingTips"];
const resultFields = ["setsAssessment", "repsAssessment", "tempoAssessment", "maxWeight", "failReason"];
const pick = (item, fields) => Object.fromEntries(fields.map(field => [field, item[field] || ""]));
const fail = (status, code) => Object.assign(new Error(), { status, code });

// Web lưu ngày tập là nửa đêm UTC, app giữ cùng cách để hai nơi ra một ngày.
const planDate = dateKey => new Date(dateKey + "T00:00:00.000Z");

const summary = plan => ({
  id: String(plan._id), client: { id: plan.clientId ? String(plan.clientId) : null, name: coachClientName(plan.clientName) },
  title: plan.title, dateKey: getVietnamDateKey(plan.planDate), status: plan.status,
  exerciseCount: (plan.sections || []).reduce((count, section) => count + (section.exercises?.length || 0), 0),
  overallAssessment: plan.overallAssessment || "",
});

async function detail(plan) {
  const { trainerNote, sections } = await workoutDetail(plan);
  return {
    ...summary(plan), trainerNote, updatedAt: plan.updatedAt.toISOString(),
    sections: sections.map((section, index) => ({ ...section, icon: plan.sections[index].icon || "" })),
  };
}

/** Giáo án của HLV khác và mã không tồn tại trả cùng một lỗi. */
export async function ownPlan(coach, id) {
  const plan = await WorkoutPlan.findOne({ _id: id, trainerId: coach.id }).lean();
  if (!plan) throw fail(404, "WORKOUT_PLAN_NOT_FOUND");
  return plan;
}

// Như web: tạo, đổi khách, gửi và nhân bản đều cần khách còn buổi với đúng HLV này.
async function assignedClient(coach, target) {
  if (target.clientId && String(target.clientId).toLowerCase() === String(coach.id)) throw fail(404, "COACH_CLIENT_UNAVAILABLE");
  try {
    const { clientId, clientEmail, clientName } = await resolveWorkoutPlanRelationship({ actorId: coach.id, ...target });
    return { clientId, clientEmail, clientName: (clientName || "").trim().slice(0, 100) || "Khách hàng" };
  } catch (error) {
    throw isWorkoutPlanRelationshipError(error) ? fail(404, "COACH_CLIENT_UNAVAILABLE") : error;
  }
}

export async function listCoachPlans(coach, { page = 1, limit = 20, search, clientId }) {
  const filter = { trainerId: coach.id };
  const conditions = [];
  if (clientId) {
    // Giáo án cũ trên web chỉ có email, chưa gắn mã tài khoản.
    const client = await User.findById(clientId).select("email").lean();
    conditions.push({ $or: [{ clientId }, ...(client?.email ? [{ clientId: null, clientEmail: client.email }] : [])] });
  }
  const key = escapeRegex(search);
  if (key) conditions.push({ title: { $regex: key, $options: "i" } });
  if (conditions.length) filter.$and = conditions;
  const [plans, total] = await Promise.all([
    WorkoutPlan.find(filter).select("clientId clientName title planDate status overallAssessment sections.exercises.name")
      .sort({ planDate: -1, createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(Number(limit)).lean(),
    WorkoutPlan.countDocuments(filter),
  ]);
  return { page: Number(page), limit: Number(limit), total, items: plans.map(summary) };
}

export const readCoachPlan = async (coach, id) => detail(await ownPlan(coach, id));

/** Mã giáo án suy ra từ mã yêu cầu, nên bấm lại sau khi mất mạng không tạo thêm bản thứ hai. */
async function insert(coach, requestId, plan) {
  const _id = createHash("sha256").update(coach.id + ":" + requestId.toLowerCase()).digest("hex").slice(0, 24);
  try {
    const created = await WorkoutPlan.create({ ...plan, _id, trainerId: coach.id });
    return { plan: await detail(created.toObject()), replay: false };
  } catch (error) {
    if (error.code !== 11000) throw error;
    return { plan: await readCoachPlan(coach, _id), replay: true };
  }
}

export async function createCoachPlan(coach, { clientRequestId, clientId, dateKey, sections, title, trainerNote, status }) {
  const client = await assignedClient(coach, { clientId });
  return insert(coach, clientRequestId, {
    ...client, title, trainerNote, status, planDate: planDate(dateKey),
    sections: sections.map((section, sortOrder) => ({ ...section, sortOrder })),
  });
}

async function save(plan, updatedAt, change) {
  const saved = await WorkoutPlan.findOneAndUpdate(
    { _id: plan._id, trainerId: plan.trainerId, status: plan.status, updatedAt: new Date(updatedAt) },
    { $set: change }, { returnDocument: "after", runValidators: true },
  ).lean();
  if (!saved) throw fail(409, "WORKOUT_PLAN_CHANGED");
  return detail(saved);
}

const contentKey = ({ clientId, title, trainerNote, status, sections }, dateKey) => JSON.stringify([
  String(clientId).toLowerCase(), title, trainerNote || "", status, dateKey,
  sections.map(section => [section.name, section.icon || "", section.exercises.map(item => pick(item, exerciseFields))]),
]);

// Bản nháp trên web có thể đã chấm trước vài bài. Sửa trên app thì giữ kết quả theo tên bài.
function keepResults(sections, saved) {
  const previous = saved.flatMap(section => section.exercises || []);
  return sections.map((section, sortOrder) => ({
    ...section, sortOrder,
    exercises: section.exercises.map(exercise => {
      const index = previous.findIndex(item => item.name === exercise.name);
      if (index < 0) return exercise;
      const [old] = previous.splice(index, 1);
      return { ...exercise, assessment: old.assessment || "", ...pick(old, resultFields) };
    }),
  }));
}

export async function editCoachPlan(coach, id, { updatedAt, ...input }) {
  const plan = await ownPlan(coach, id);
  // Lần lưu trước đã xong mà app chưa nhận được phản hồi.
  if (contentKey(plan, getVietnamDateKey(plan.planDate)) === contentKey(input, input.dateKey)) return detail(plan);
  if (plan.status !== "draft") throw fail(409, "WORKOUT_PLAN_LOCKED");
  const { clientId, title, trainerNote, status, dateKey, sections } = input;
  const needsClient = status === "published" || String(plan.clientId) !== clientId.toLowerCase();
  return save(plan, updatedAt, {
    ...(needsClient && await assignedClient(coach, { clientId })), title, trainerNote, status,
    planDate: planDate(dateKey), sections: keepResults(sections, plan.sections),
  });
}

export async function assessCoachPlan(coach, id, { updatedAt, status, overallAssessment, results }) {
  const plan = await ownPlan(coach, id);
  const exercises = plan.sections.flatMap(section => section.exercises || []);
  if (results.length !== exercises.length) throw fail(409, "WORKOUT_PLAN_CHANGED");
  const saved = exercises.map(item => pick(item, resultFields));
  const next = results.map(item => pick(item, resultFields));
  if (plan.status === status && (plan.overallAssessment || "") === overallAssessment && JSON.stringify(saved) === JSON.stringify(next)) {
    return detail(plan);
  }
  if (plan.status !== "published") throw fail(409, "WORKOUT_PLAN_LOCKED");
  let index = 0;
  const sections = plan.sections.map(section => ({
    ...section, exercises: (section.exercises || []).map(item => ({ ...item, ...next[index++] })),
  }));
  return save(plan, updatedAt, { status, overallAssessment, sections });
}

export async function copyCoachPlan(coach, id, { clientRequestId, dateKey }) {
  const { clientId, clientEmail, title, trainerNote, sections } = await ownPlan(coach, id);
  const client = await assignedClient(coach, clientId ? { clientId } : { clientEmail });
  const suffix = " (Bản sao)";
  return insert(coach, clientRequestId, {
    ...client, title: title.slice(0, 200 - suffix.length) + suffix, trainerNote, status: "draft", planDate: planDate(dateKey),
    sections: sections.map(({ name, icon, exercises }, sortOrder) => ({
      name, icon, sortOrder, exercises: (exercises || []).map(item => pick(item, exerciseFields)),
    })),
  });
}

/** Xóa giáo án cùng phần trao đổi của nó, như trên web. */
export async function removeCoachPlan(coach, id) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const { deletedCount } = await WorkoutPlan.deleteOne({ _id: id, trainerId: coach.id }).session(session);
      if (!deletedCount) throw fail(404, "WORKOUT_PLAN_NOT_FOUND");
      await deleteCoachingCommentsForTargets({ targets: [{ targetType: "workout_plan", targetId: id }], session });
    });
  } finally {
    await session.endSession();
  }
  return { id };
}
