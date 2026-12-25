import type { F1Prediction, F1StageDesign, F1StageDesignState, F1StageSuggestion } from "@htcoaching/contracts";
import { f1Prediction, readyCustomer } from "./f1Fixtures";

const none = { weightKg: null, bmi: null, waistCm: null, hipCm: null, bodyFatPercent: null, restingHeartRate: null };
export const suggestionOf = (phase: F1StageSuggestion["phase"]): F1StageSuggestion => ({
  phase, weeks: phase === "phase_1" ? 6 : 8, objective: phase === "phase_1" ? "Xây lại nền vận động an toàn." : "Tăng dần sức mạnh bền.",
  reason: "Khách còn lỗi chuyển động.", focus: phase === "phase_1" ? ["Tăng khả năng ổn định cơ thể"] : ["Tăng sức mạnh theo từng giai đoạn"],
  changes: ["Tư thế ổn hơn"], exit: ["Ít bù trừ hơn"],
  metrics: [
    { key: "weightKg", now: 68, expected: 66.4 }, { key: "bmi", now: 26.2, expected: 25.6 }, { key: "hipCm", now: null, expected: null },
    { key: "restingHeartRate", now: 78, expected: 75 },
  ],
});
const { metrics: _metrics, phase, weeks, ...text } = suggestionOf("phase_1");
export const design: F1StageDesign = {
  ...text, phase, weeks, days: [true, false, true, false, true, false, false], minutes: 60, split: "full_body", method: "", note: "", overrides: none,
};
export const designState: F1StageDesignState = {
  customer: { name: readyCustomer.name, code: readyCustomer.code }, blocker: null, mode: null, adjusted: [],
  open: { order: 1, revision: null, saved: false, suggested: "phase_1", systemWeeks: null, design },
};
/** Sau khi HLV lưu giai đoạn 1 có chỉnh cân nặng. */
export const designedState = (saved: F1StageDesign = design): F1StageDesignState => ({
  ...designState, mode: { current: "trainer", locked: false, switchFrom: 2 }, adjusted: [{ order: 1, key: "weightKg", system: 66.4 }],
  open: { order: 1, revision: "f".repeat(24), saved: true, suggested: "phase_1", systemWeeks: null, design: saved },
});
export const designedPrediction: F1Prediction = {
  ...f1Prediction, designed: true, locked: true, target: null, stages: [{
    ...f1Prediction.stages[0]!, schedule: { sessions: 3, minutes: 60, method: "Full Body Workout", days: design.days, note: "" },
    metrics: [{ key: "weightKg", now: 68, expected: 66, change: -2, range: { min: 66, max: 66 } }],
  }],
};
