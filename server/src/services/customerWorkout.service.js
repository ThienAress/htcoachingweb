import Exercise from "../models/Exercise.js";
import User from "../models/User.js";
import WorkoutPlan from "../models/WorkoutPlan.js";
import { getVietnamDateKey } from "../utils/dateKey.js";

// Cùng quy tắc với Hôm nay. Email chỉ định danh bản cũ chưa gắn tài khoản.
export function customerWorkoutFilter(clientId, email) {
  const ownership = [{ clientId }];
  if (email) ownership.push({ clientId: null, clientEmail: email });
  return { $or: ownership, status: { $in: ["published", "completed"] } };
}

export function trainerLabel(trainer) {
  const name = trainer?.name?.trim();
  if (!name || name.includes("@") || name.replace(/\D/g, "").length >= 8) return "Huấn luyện viên";
  return name;
}

function summary(plan) {
  return {
    id: String(plan._id), title: plan.title, dateKey: getVietnamDateKey(plan.planDate),
    status: plan.status, trainerName: trainerLabel(plan.trainerId),
    exerciseCount: (plan.sections || []).reduce((count, section) => count + (section.exercises?.length || 0), 0),
  };
}

const planFields = "title planDate trainerId status";
export async function customerWorkoutPlans(clientId, { page = 1, limit = 20 }, id, trainerId) {
  const user = await User.findById(clientId).select("email").lean();
  if (!user) throw Object.assign(new Error(), { status: 404, code: "WORKOUT_PLAN_NOT_FOUND" });
  const filter = customerWorkoutFilter(clientId, user.email);
  if (trainerId) filter.trainerId = trainerId;
  if (id) {
    const plan = await WorkoutPlan.findOne({ ...filter, _id: id })
      .select(planFields + " trainerNote overallAssessment sections")
      .populate("trainerId", "name").lean();
    if (!plan) throw Object.assign(new Error(), { status: 404, code: "WORKOUT_PLAN_NOT_FOUND" });
    return workoutDetail(plan);
  }
  const [plans, total] = await Promise.all([
    WorkoutPlan.find(filter).select(planFields + " sections.exercises.name")
      .populate("trainerId", "name").sort({ planDate: -1, _id: -1 })
      .skip((page - 1) * limit).limit(Number(limit)).lean(),
    WorkoutPlan.countDocuments(filter),
  ]);
  return { page: Number(page), limit: Number(limit), total, items: plans.map(summary) };
}

export async function workoutDetail(plan) {
  const sections = plan.sections || [];
  const names = sections.flatMap(section => (section.exercises || []).map(item => item.name));
  const catalog = await Exercise.find({ name: { $in: [...new Set(names)].slice(0, 500) } })
    .select("name").limit(500).lean();
  const exercises = new Map(catalog.map(item => [item.name, String(item._id)]));
  const entry = item => ({
    name: item.name, exerciseId: exercises.get(item.name) ?? null,
    sets: item.sets || "", reps: item.reps || "", tempo: item.tempo || "", duration: item.duration || "",
    ...(item.rpe != null && { rpe: String(item.rpe) }), ...(item.rir != null && { rir: String(item.rir) }),
    maxWeight: item.maxWeight || "", coachingTips: item.coachingTips || "",
    assessment: item.assessment || "", setsAssessment: item.setsAssessment || "",
    repsAssessment: item.repsAssessment || "", tempoAssessment: item.tempoAssessment || "",
    failReason: item.failReason || "",
  });
  return {
    ...summary(plan), trainerNote: plan.trainerNote || "", overallAssessment: plan.overallAssessment || "",
    sections: sections.map(section => ({
      name: section.name, exercises: (section.exercises || []).map(entry),
    })),
  };
}
