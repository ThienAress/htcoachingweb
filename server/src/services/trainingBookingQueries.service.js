import TrainingSchedule from "../models/TrainingSchedule.js";
import User from "../models/User.js";
import { addDaysToDateKey, getAppDayOfWeek, getVietnamDateKey, getVietnamDayRangeUtc } from "../utils/dateKey.js";
import { trainerLabel } from "./customerWorkout.service.js";
import { isCoachAssignmentError } from "./effectiveCoach.service.js";
import {
  CLIENT_EDIT_COOLDOWN_MS, CLIENT_TRAINING_TYPE, isUpcomingBooking, resolveClientTrainer,
} from "./trainingScheduleCommand.service.js";

export const trainerBusyTimes = (trainerId, occurrenceDateKey) => TrainingSchedule.find({
  trainerId, occurrenceDateKey, status: "scheduled", isActive: true,
}).select("startTime endTime startAt endAt occurrenceDateKey").sort({ startAt: 1 }).limit(96).lean();

export async function bookingTrainer(clientId) {
  const { trainerId } = await resolveClientTrainer({ clientId });
  const trainer = await User.findById(trainerId).select("name role").lean();
  return trainer && { _id: trainer._id, name: trainer.role === "admin" ? "Hoàng Thiện" : trainer.name };
}

export function trainingWeek(dateKey) {
  const startDateKey = addDaysToDateKey(dateKey, -getAppDayOfWeek(dateKey));
  const endDateKey = addDaysToDateKey(startDateKey, 6);
  const start = getVietnamDayRangeUtc(startDateKey).start;
  const end = getVietnamDayRangeUtc(endDateKey).end;
  const filter = {
    status: { $in: ["scheduled", "completed"] },
    $or: [
      { occurrenceDateKey: { $gte: startDateKey, $lte: endDateKey } },
      { occurrenceDateKey: { $in: [null, ""] }, startAt: { $gte: start, $lt: end } },
      { occurrenceDateKey: { $in: [null, ""] }, startAt: null, expiresAt: { $gt: start, $lte: end } },
    ],
  };
  return { startDateKey, filter };
}

// Lịch cũ chỉ có mốc hết hạn là giờ kết thúc. 00:00 thuộc cuối ngày hôm trước.
export const bookingDate = item => item.occurrenceDateKey ||
  getVietnamDateKey(item.startAt || new Date(item.expiresAt.getTime() - 1));

export async function customerTrainingWeek(clientId, dateKey) {
  const { startDateKey, filter } = trainingWeek(dateKey);
  const [rows, trainer] = await Promise.all([
    TrainingSchedule.find({ ...filter, clientId })
      .select("occurrenceDateKey startAt expiresAt startTime endTime status trainerId exerciseType notes " +
        "isActive lastClientEditAt lastClientEdit revision")
      .populate("trainerId", "name role").sort({ startAt: 1, startTime: 1 }).limit(100).lean(),
    bookingTrainer(clientId).catch(error => {
      if (isCoachAssignmentError(error)) return null;
      throw error;
    }),
  ]);
  const now = new Date();
  const items = rows.map(row => {
    const lastEdit = row.lastClientEditAt || row.lastClientEdit;
    const canCancel = isUpcomingBooking(row, now);
    const canEdit = canCancel && !!trainer && String(trainer._id) === String(row.trainerId?._id) &&
      row.exerciseType === CLIENT_TRAINING_TYPE && (!lastEdit || now - lastEdit >= CLIENT_EDIT_COOLDOWN_MS);
    return {
      id: String(row._id), occurrenceDateKey: bookingDate(row), startTime: row.startTime, endTime: row.endTime,
      trainerName: row.trainerId?.role === "admin" ? "Hoàng Thiện" : trainerLabel(row.trainerId),
      exerciseType: row.exerciseType, notes: row.notes || "", status: row.status, revision: row.revision ?? 0,
      lastEditAt: lastEdit?.toISOString() ?? null, canEdit, canCancel,
    };
  });
  return { startDateKey, trainerName: trainer ? trainerLabel(trainer) : null, items };
}
