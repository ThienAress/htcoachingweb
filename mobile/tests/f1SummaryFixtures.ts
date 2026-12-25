import type { F1Summary, F1SummaryStage } from "@htcoaching/contracts";
import { doneIntake, f1Prediction, readyCustomer, savedAssessment } from "./f1Fixtures";
import { stageReview } from "./f1StageFixtures";

const { next: _next, ...result } = stageReview;
const { healthScreening, lifestyleNutrition, trainingProfileGoal, bodyMetrics } = doneIntake;
const profile = { healthScreening, lifestyleNutrition, trainingProfileGoal };
const { code, name, age, gender } = readyCustomer;

export const firstStage: F1SummaryStage = {
  order: 1, plan: f1Prediction.stages[0]!, designed: false, body: { ...bodyMetrics, heightCm: 161, weightKg: 68, bmi: 26.2, waistCm: 84, hipCm: 98 }, profile, result,
};
export const secondStage: F1SummaryStage = {
  order: 2, designed: true, result: null,
  plan: { ...f1Prediction.stages[1]!, order: 2, phase: "phase_2", weeks: 8, schedule: { sessions: 3, minutes: 60, method: "Upper / Lower", days: [true, false, true, false, true, false, false], note: "" } },
  body: { heightCm: 161, weightKg: 65, bmi: 25.1, bodyFatPercent: null, waistCm: 81, hipCm: null, restingHeartRate: null },
  profile: { ...profile, trainingProfileGoal: { ...trainingProfileGoal, targetWeightKg: 57 } },
};
export const f1Summary: F1Summary = {
  customer: { code, name, age, gender, occupation: "Kế toán" }, stages: [firstStage, secondStage], assessment: savedAssessment.saved,
};
