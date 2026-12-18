import type {
  BodyAssessment, DailyHabit, JournalDay, Progress, WeeklyCheckin, WeeklyPeriod,
} from "@htcoaching/contracts";
import { profile } from "./fixtures";

export const day: JournalDay = {
  dateKey: "2026-12-18", accessMode: "coaching", revision: 0, journalId: null, status: "draft",
  canEdit: true, canManageHabits: true, correctionCount: 0, sharedNote: "",
  wellness: {
    sleepHours: null, steps: null, waterMl: null, energy: null, stress: null, hunger: null,
    pain: null, soreness: null, painArea: "",
  },
};
export const target = { targets: { sleepHours: 8, steps: 6000, waterMl: 2000 }, note: "Uống đều trong ngày" };
export const at = "2026-12-18T03:01:00.000Z";
export const timeline = [{ at, id: "1", actorRole: "trainer", label: "Đã nhận xét" }];
export const habit = {
  id: profile.id, createdByRole: "user", category: "movement", status: "active", visibility: "private",
  title: "Đi bộ", description: "Mỗi sáng", version: 1, schedule: { daysOfWeek: [4], startDateKey: day.dateKey },
} as const;
export const dailyHabit: DailyHabit = {
  ...habit, schedule: { ...habit.schedule, daysOfWeek: [4] },
  currentStreak: 4, scheduledToday: true, completion: null,
};
const periods: WeeklyPeriod[] = [
  { index: 1, rangeStartDateKey: "2026-12-01", startDateKey: "2026-12-07", endDateKey: "2026-12-13" },
  { index: 2, rangeStartDateKey: "2026-12-14", startDateKey: "2026-12-14", endDateKey: "2026-12-20" },
  { index: 3, rangeStartDateKey: "2026-12-21", startDateKey: "2026-12-21", endDateKey: "2026-12-31" },
];
export const calendar = { today: day.dateKey, accessMode: "coaching", periods };
export const week: WeeklyCheckin = {
  accessMode: "coaching", weekStartDateKey: "2026-12-14", writeMode: "current", checkinId: null, revision: 0,
  correctionCount: 0, trainerReview: null, status: "draft",
  body: { weightKg: null, waistCm: null, hipCm: null, abdomenCm: null, bodyFatPercent: null, skeletalMusclePercent: null },
};
export const history = {
  items: [{ action: "create", changedAt: at, reason: "", changes: [{ field: "weightKg", before: null, after: 63.5 }] }],
  page: 1, limit: 20, total: 1,
};
const rate = { numerator: 0, denominator: 0, percent: null };
const metric = { current: null, delta: null, series: [] };
const average = { average: null, count: 0 };
const latest = { latest: null, latestDateKey: null, count: 0 };
export const emptyProgress: Progress = {
  accessMode: "coaching",
  range: { days: 30, startDateKey: "2026-11-19", endDateKey: day.dateKey },
  bodyProgress: {
    weightKg: metric, waistCm: metric, hipCm: metric, abdomenCm: metric,
    bodyFatPercent: metric, skeletalMusclePercent: metric, waistHipRatio: metric,
  },
  compliance: {
    scheduleAttendance: rate, workoutCompletion: rate, coachingCompletion: rate, mealCompliance: rate, habitCompliance: rate,
  },
  wellness: {
    sleepHours: average, steps: average, waterMl: average, energy: latest, stress: latest,
    hunger: latest, soreness: latest, pain: latest, daily: [],
  },
};
const current = { dateKey: week.weekStartDateKey, periodStartDateKey: week.weekStartDateKey, value: 63.5 };
const earlier = { dateKey: "2026-12-07", periodStartDateKey: "2026-12-01", value: 64 };
const observation = {
  dateKey: day.dateKey, sleepHours: 7.5, energy: 8, pain: 0, hunger: null,
  waterMl: null, steps: null, soreness: null, stress: null,
};
export const progress: Progress = {
  ...emptyProgress,
  bodyProgress: { ...emptyProgress.bodyProgress, weightKg: { current, delta: -0.5, series: [earlier, current] } },
  compliance: { ...emptyProgress.compliance, mealCompliance: { numerator: 3, denominator: 4, percent: 75 } },
  wellness: {
    ...emptyProgress.wellness, daily: [observation], sleepHours: { average: 7.5, count: 1 },
    energy: { latest: 8, latestDateKey: day.dateKey, count: 1 }, pain: { latest: 0, latestDateKey: day.dateKey, count: 1 },
  },
};
const segment = { leanKg: 2.5, fatKg: 1, leanReferencePercent: 110, fatReferencePercent: 95 };
export const assessment: BodyAssessment = {
  weekStartDateKey: current.dateKey, measuredDateKey: day.dateKey, note: "Đo buổi sáng",
  deviceLabel: "Máy A", referenceBasis: "Chuẩn A",
  segments: { leftArm: segment, rightArm: segment, trunk: segment, leftLeg: segment, rightLeg: segment },
};
export const assessments = { items: [assessment], page: 1, limit: 20, total: 1 };
