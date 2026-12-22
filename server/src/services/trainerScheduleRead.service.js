import TrainingSchedule from "../models/TrainingSchedule.js";

// Các buổi sắp dạy, gồm lịch cũ theo thứ trong tuần chưa có mốc startAt.
export function upcomingTrainerFilter(trainerId, now = new Date()) {
  return {
    trainerId,
    status: "scheduled",
    isActive: true,
    $or: [
      { startAt: { $gt: now } },
      { startAt: { $exists: false }, expiresAt: { $gt: now } },
    ],
  };
}

export function upcomingTrainerSchedules(filter) {
  return TrainingSchedule.find(filter).sort({ startAt: 1, dayOfWeek: 1, startTime: 1, _id: 1 });
}
