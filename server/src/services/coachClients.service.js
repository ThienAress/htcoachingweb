import { weeklyMeasurements } from "@htcoaching/contracts";
import TrainingSchedule from "../models/TrainingSchedule.js";
import { getVietnamDateKey } from "../utils/dateKey.js";
import { listBodyAssessments } from "./bodyAssessmentRead.service.js";
import { clientNames, coachClientName, coachNutrition, coachRoster, requireCoachMeal } from "./coachMealFeed.service.js";
import { listTrainerClientHabits } from "./coachingHabitRead.service.js";
import { customerHabit } from "./customerJournal.service.js";
import { assessmentsView, progressView } from "./customerProgress.service.js";
import { customerWorkoutPlans } from "./customerWorkout.service.js";
import { assertEffectiveCoachAccess, isCoachAssignmentError } from "./effectiveCoach.service.js";
import { getMealPhotoUrl } from "./mealPhoto.service.js";
import { getTrainerClientAttention } from "./trainerClientAttention.service.js";
import { getTrainerClientOverview } from "./trainerOverview.service.js";
import { upcomingTrainerFilter, upcomingTrainerSchedules } from "./trainerScheduleRead.service.js";
import { getCoachClientWellnessTarget } from "./wellnessTarget.service.js";

const unavailable = () => Object.assign(new Error(), { status: 404, code: "COACH_CLIENT_UNAVAILABLE" });
const clientView = (id, name) => ({ id: String(id), name: coachClientName(name) });

export async function listCoachClients(actor) {
  const roster = await coachRoster(actor);
  return roster.map(({ id, name, sessions }) => ({ ...clientView(id, name), sessions }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id));
}

// Cả hồ sơ, ảnh, số đo và hai mức giáo án đều kiểm lại phân công hiện tại.
export async function readAssignedClient(actor, params, query, read) {
  const { clientId } = params;
  if (clientId.toLowerCase() === String(actor.id)) throw unavailable();
  try {
    await assertEffectiveCoachAccess({ actor, clientId });
    return await read(actor, params, query);
  } catch (error) {
    if (isCoachAssignmentError(error) || error.statusCode === 403) throw unavailable();
    throw error;
  }
}

function journalView(day) {
  if (day?.status !== "submitted") return null;
  const { sleepHours, waterMl, steps, energy, hunger, stress, soreness, pain } = day.wellness;
  return {
    wellness: { sleepHours, waterMl, steps, energy, hunger, stress, soreness, pain },
    sharedNote: day.notes.shared,
  };
}

function nutritionView(day) {
  if (!day?.nutrition?.submittedAt) return null;
  const detail = coachNutrition(day.nutrition);
  return detail.entries.length ? { id: day._id, ...detail } : null;
}

function habitViews(items, day) {
  const marks = new Map(day?.habitCompletions?.map(mark => [mark.lineageKey, mark.status]));
  return items.filter(item => item.status !== "archived").map(item => {
    const { title, description, status, createdByRole, schedule } = customerHabit(item);
    return {
      title, description, status, createdByRole, schedule,
      currentStreak: item.currentStreak, scheduledToday: item.scheduledToday,
      completion: marks.get(item.lineageKey) ?? null,
    };
  });
}

function weekView(week) {
  if (!week || !["submitted", "reviewed"].includes(week.status)) return null;
  return {
    weekStartDateKey: week.weekStartDateKey, status: week.status,
    body: Object.fromEntries(Object.keys(weeklyMeasurements.shape).map(key => [key, week.body?.[key] ?? null])),
  };
}

function coachingView(day) {
  if (!day) return null;
  return {
    title: day.title, note: day.note || "", completed: day.clientStatus === "completed",
    feedback: day.feedback,
    exercises: (day.exercises || []).map(item => ({
      name: item.name, sets: item.sets ?? 0, reps: item.reps || "", weight: item.weight || "",
      completed: Boolean(item.completed), feedback: item.feedback,
    })),
  };
}

export async function readCoachClient(actor, { clientId }, { dateKey, days }) {
  const [overview, habits, target] = await Promise.all([
    getTrainerClientOverview({ actor, clientId, dateKey, days: Number(days), includeCoachingFeedback: true }),
    listTrainerClientHabits({ actor, clientId, dateKey }),
    getCoachClientWellnessTarget({ actor, clientId }),
  ]);
  const { journal, coaching } = overview.today.sections;
  if (journal.status === "error" || coaching.status === "error") {
    throw Object.assign(new Error(), { status: 503, code: "COACH_CLIENT_READ_FAILED" });
  }
  return {
    client: clientView(overview.client._id, overview.client.name), dateKey,
    journal: journalView(journal.day), nutrition: nutritionView(journal.day),
    target: target && { targets: target.targets, note: target.note },
    habits: habitViews(habits.items, journal.day),
    progress: progressView(overview.progress), weekly: weekView(overview.weeklyCheckin),
    coachingDay: coachingView(coaching.day),
  };
}

export async function coachClientPhoto(actor, { clientId, photoId }, { journalId }) {
  const { report } = await requireCoachMeal(actor, journalId);
  if (String(report.clientId) !== clientId.toLowerCase()) throw unavailable();
  return getMealPhotoUrl({ actor, photoId, coachReport: report });
}

export async function coachClientAttention(_actor, { clientId }, { dateKey }) {
  const { items } = await getTrainerClientAttention({ clientId, dateKey });
  return items.map(({ code, dateKey: latest, count }) => ({ code, dateKey: latest, count }));
}

export const coachClientPlans = (actor, { clientId, planId }, query) =>
  customerWorkoutPlans(clientId, query, planId, actor.id);

export async function coachClientAssessments(actor, { clientId }, query) {
  const result = await listBodyAssessments({ actor, clientId, trainer: true, query });
  return assessmentsView(result);
}

export async function listCoachSchedules(actor, query) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const names = await clientNames(actor);
  if (!names.size) return { page, limit, total: 0, items: [] };
  const filter = { ...upcomingTrainerFilter(actor.id), clientId: { $in: [...names.keys()] } };
  const [total, schedules] = await Promise.all([
    TrainingSchedule.countDocuments(filter),
    upcomingTrainerSchedules(filter).select("clientId occurrenceDateKey startAt dayOfWeek startTime endTime exerciseType notes revision")
      .skip((page - 1) * limit).limit(limit).lean(),
  ]);
  const items = schedules.map(item => ({
    id: String(item._id), client: clientView(item.clientId, names.get(String(item.clientId))),
    dateKey: item.occurrenceDateKey || (item.startAt ? getVietnamDateKey(item.startAt) : null),
    dayOfWeek: item.dayOfWeek, startTime: item.startTime, endTime: item.endTime,
    exerciseType: item.exerciseType, notes: item.notes || "", revision: item.revision ?? 0,
  }));
  return { page, limit, total, items };
}
