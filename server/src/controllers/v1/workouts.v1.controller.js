import {
  bookingResponse, busyTimesResponse, exerciseDetailResponse, exerciseListResponse,
  exerciseSuggestionResponse, trainingWeekResponse, workoutPlanListResponse, workoutPlanResponse,
} from "@htcoaching/contracts";
import { deriveTechnicalDifficultyRating } from "../../models/Exercise.js";
import { customerWorkoutPlans } from "../../services/customerWorkout.service.js";
import {
  exerciseMuscleGroups, findExercise, listExercises, submitExerciseSuggestion,
} from "../../services/exerciseCatalog.service.js";
import {
  cancelTrainingOccurrence, createTrainingOccurrence, resolveClientTrainer, rescheduleTrainingOccurrence,
} from "../../services/trainingScheduleCommand.service.js";
import { bookingDate, customerTrainingWeek, trainerBusyTimes } from "../../services/trainingBookingQueries.service.js";
import { getVietnamDateKey } from "../../utils/dateKey.js";
import { respond } from "./respond.js";

export const plans = respond(workoutPlanListResponse, req => customerWorkoutPlans(req.user.id, req.query));
export const plan = respond(workoutPlanResponse, req => customerWorkoutPlans(req.user.id, {}, req.params.id));

function media(value, video = false) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (url.hostname === "res.cloudinary.com") return url.href;
  if (!video && ["images.unsplash.com", "htcoachingweb.io.vn"].includes(url.hostname)) return url.href;
  if (video && ["www.youtube.com", "youtube.com", "youtu.be"].includes(url.hostname)) return url.href;
  return null;
}

const exerciseRow = item => ({
  id: String(item._id), name: item.name, muscleGroup: item.muscleGroup,
  technicalDifficultyRating: deriveTechnicalDifficultyRating(item.technicalDifficulty),
  imageUrl: media(item.imageUrl),
});

export const exercises = respond(exerciseListResponse, async req => {
  const { page, limit, search, muscleGroup, technicalDifficultyRating, equipment } = req.query;
  const [results, muscleGroups] = await Promise.all([
    listExercises({
      page: Number(page ?? 1), limit: Number(limit ?? 20), search: search?.trim(),
      muscleGroup, technicalDifficultyRating, equipment, library: true,
    }),
    exerciseMuscleGroups(),
  ]);
  const items = results.items.map(item => ({
    ...exerciseRow(item),
    ...(req.query.view === "library" ? { preview: (item.description || "").trim().slice(0, 240) } : {}),
  }));
  return { ...results, muscleGroups, items };
});

export const suggestExercise = respond(exerciseSuggestionResponse, async (req, res) => {
  const name = req.body.name.trim();
  await submitExerciseSuggestion({ name, description: name }, req.user.id);
  res.status(201);
  return { received: true };
});

export const exercise = respond(exerciseDetailResponse, async req => {
  const item = await findExercise(req.params.id)
    .select("name muscleGroup description instructions technicalDifficulty imageUrl videoUrl");
  if (!item) throw Object.assign(new Error(), { status: 404, code: "EXERCISE_NOT_FOUND" });
  return {
    ...exerciseRow(item), description: item.description || "", videoUrl: media(item.videoUrl, true),
    instructions: (item.instructions || []).map(step => ({ title: step.title, description: step.description || "" })),
  };
});

export const week = respond(trainingWeekResponse, req => customerTrainingWeek(req.user.id, req.query.dateKey));
export const busyTimes = respond(busyTimesResponse, async req => {
  const { occurrenceDateKey } = req.query;
  if (occurrenceDateKey < getVietnamDateKey()) throw Object.assign(new Error(), { status: 400, code: "INVALID_DATE_KEY" });
  const { trainerId } = await resolveClientTrainer({ clientId: req.user.id });
  const slots = await trainerBusyTimes(trainerId, occurrenceDateKey);
  return slots.map(({ startTime, endTime }) => ({ startTime, endTime }));
});

const changeBooking = command => respond(bookingResponse, async (req, res) => {
  const { clientRequestId, revision, occurrenceDateKey, startTime, endTime, notes } = req.body;
  const input = command === cancelTrainingOccurrence
    ? { revision, requestId: clientRequestId.toLowerCase(), reason: "Khách hàng hủy lịch" }
    : { occurrenceDateKey, startTime, endTime, notes, revision, requestId: clientRequestId.toLowerCase() };
  const result = await command({
    actor: req.user, source: "client", scheduleId: req.params.id, input, appBooking: true,
    requestContext: { ipAddress: req.ip, userAgent: req.get("user-agent") },
  });
  const { schedule, idempotentReplay } = result;
  if (!schedule) throw Object.assign(new Error(), { status: 404, code: "SCHEDULE_NOT_FOUND" });
  if (command === createTrainingOccurrence && !idempotentReplay) res.status(201);
  return { id: String(schedule._id), occurrenceDateKey: bookingDate(schedule), idempotentReplay };
});

export const createBooking = changeBooking(createTrainingOccurrence);
export const editBooking = changeBooking(rescheduleTrainingOccurrence);
export const cancelBooking = changeBooking(cancelTrainingOccurrence);
