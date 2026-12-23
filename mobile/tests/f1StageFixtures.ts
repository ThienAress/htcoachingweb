import type { F1PhaseReview, F1PhaseReviewForm, F1PhaseReviews, F1StageGoals } from "@htcoaching/contracts";
import { emptyIntake, f1Prediction } from "./f1Fixtures";

/** Phiếu trống của giai đoạn 1: một lời khuyên, ba cách ghi bài test, một biểu hiện sai cũ. */
export const stageForm: F1PhaseReviewForm = {
  order: 1, phase: "phase_1", weeks: 6, revision: null, heightCm: 164, planned: 18, saved: null,
  start: { weightKg: 70, waistCm: 84, hipCm: null, bodyFatPercent: 32, restingHeartRate: 78 },
  checks: [{ text: "Khởi động hiệu chỉnh trước mỗi buổi", status: null }],
  retests: [
    { metric: "upperBodyPush", name: "Wall Push-Up", tier: "easy", kind: "reps", target: null, before: { sets: 3, value: 8, level: "average" }, saved: null },
    { metric: "cardioCapacity", name: "Treadmill Walk", tier: null, kind: "minutes", target: null, before: { sets: null, value: 18, level: "average" }, saved: null },
    { metric: "coreStrength", name: "Hollow Hold", tier: null, kind: "manual", target: null, before: { sets: null, value: null, level: "low" }, saved: null },
  ],
  squat: [{ view: "anterior", key: "knees_move_inward", label: "", status: "persists" }],
};
export const stageGoals: F1StageGoals = {
  order: 2, revision: "2026-12-24T03:00:00.000Z", confirmed: false, healthScreening: emptyIntake.healthScreening,
  lifestyleNutrition: emptyIntake.lifestyleNutrition,
  trainingProfileGoal: {
    currentlyTraining: true, trainingDaysPerWeek: 3, sessionDurationMinutes: 60, primaryGoal: "fat_loss", targetWeightKg: 62, targetTimeframe: "3 tháng",
  },
};
export const stageReview: F1PhaseReview = {
  order: 1, phase: "phase_1", weeks: 6, measuredOn: "2026-12-24", score: 76.5, decision: "extend", next: null,
  parts: [
    { key: "sessions", points: 18, max: 20 }, { key: "advice", points: 10, max: 20 }, { key: "retest", points: 24, max: 30 },
    { key: "ohsa", points: 10, max: 10 }, { key: "body", points: null, max: null },
  ],
  warnings: ["Khách giảm cân nhanh hơn khuyến nghị."], safetyNote: "", gaps: [{ text: "Khởi động hiệu chỉnh trước mỗi buổi", points: 12.5 }],
  to80: 3.5, to90: 13.5,
  measures: [{ key: "weightKg", start: 70, expected: 68.2, actual: 68 }, { key: "bmi", start: null, expected: null, actual: 25.3 }],
};
export const stageSaved: F1PhaseReviewForm = {
  ...stageForm, revision: "2026-12-24T03:00:00.000Z", checks: [{ text: stageForm.checks[0]!.text, status: "partial" }],
  retests: stageForm.retests.map((item, index) => index ? item : { ...item, saved: { sets: 3, value: 10, level: "good" } }),
  squat: [{ view: "anterior", key: "knees_move_inward", label: "", status: "resolved" }, { view: "lateral", key: "", label: "Tay rớt về phía trước", status: "new" }],
  saved: {
    measuredOn: "2026-12-24", actual: { weightKg: 68, waistCm: 82, hipCm: null, bodyFatPercent: null, restingHeartRate: null },
    adherence: { planned: 18, completed: 16, nutrition: "good", sleep: "fair" }, safety: { newPain: false, newInjury: false, warningSigns: false, note: "" },
  },
};
export const noStages: F1PhaseReviews = { blocker: null, designOnWeb: false, reviews: [], edit: null, next: stageForm, goals: null };
export const reviewedStages: F1PhaseReviews = { ...noStages, reviews: [stageReview], edit: stageSaved, next: null, goals: stageGoals };
export const openedStages: F1PhaseReviews = {
  ...reviewedStages, goals: { ...stageGoals, confirmed: true }, next: { ...stageForm, order: 2, phase: "phase_2", weeks: 8, planned: 24 },
  reviews: [{ ...stageReview, next: { designed: false, carry: ["Khởi động hiệu chỉnh trước mỗi buổi"], stage: { ...f1Prediction.stages[1]!, reason: "Khách đạt 76,5%." } } }],
};
