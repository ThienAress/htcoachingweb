import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const count = z.int().nonnegative();
const number = (min: number, max: number) => z.number().min(min).max(max);
const whole = (min: number, max: number) => z.int().min(min).max(max);
const text = z.string().trim().max(500);

/** Giới hạn nhập liệu, khớp `VALUE_LIMITS` của máy chủ. */
export const SELF_ASSESSMENT_LIMITS = {
  age: [14, 90], heightCm: [100, 230], weightKg: [30, 250], waistCm: [40, 200], hipCm: [50, 200],
  restingHeartRate: [30, 140], sleepHours: [0, 14], trainingDaysPerWeek: [0, 7], sessionDurationMinutes: [0, 240],
  painLevel: [0, 10], reps: [0, 300], seconds: [0, 1800], minutes: [5, 60], endHeartRate: [60, 230],
} as const;
const limits = SELF_ASSESSMENT_LIMITS;

export const selfAssessmentWarningSign = z.enum([
  "chest_pain", "dizziness", "shortness_of_breath", "radiating_pain", "balance_loss",
]);
export const selfAssessmentPainArea = z.enum([
  "neck", "shoulder", "elbow_wrist", "upper_back", "lower_back", "hip", "knee", "ankle_foot",
]);
const metric = z.enum(["upperBodyPush", "lowerBody", "coreEndurance", "cardio"]);
const level = z.enum(["needs_improvement", "fair", "good", "very_good", "excellent"]).nullable();

const screening = z.strictObject({
  hasPainNow: z.boolean(), painLevel: whole(...limits.painLevel),
  painLocation: z.array(selfAssessmentPainArea).max(8), warningSigns: z.array(selfAssessmentWarningSign).max(5),
  injuries: text, currentConditions: text, surgeries: text, medications: text, doctorRestrictions: text,
});
const profile = z.strictObject({
  age: whole(...limits.age).nullable(), gender: z.enum(["male", "female", ""]),
  heightCm: number(...limits.heightCm).nullable(), weightKg: number(...limits.weightKg).nullable(),
  waistCm: number(...limits.waistCm).nullable(), hipCm: number(...limits.hipCm).nullable(),
  restingHeartRate: whole(...limits.restingHeartRate).nullable(), sleepHours: number(...limits.sleepHours).nullable(),
  stressLevel: z.enum(["low", "medium", "high", ""]),
  workActivityLevel: z.enum(["sedentary", "standing", "active", "heavy_labor", ""]),
});
const training = z.strictObject({
  currentlyTraining: z.boolean(), trainingExperience: z.enum(["none", "beginner", "intermediate", "advanced", ""]),
  trainingDaysPerWeek: whole(...limits.trainingDaysPerWeek).nullable(),
  sessionDurationMinutes: whole(...limits.sessionDurationMinutes).nullable(),
  breakDuration: z.string().trim().max(60),
  primaryGoal: z.enum(["fat_loss", "weight_gain", "muscle_gain", "maintenance", ""]),
  equipment: z.enum(["none", "home_basic", "gym", ""]),
});
const tests = z.strictObject({
  upperBodyPush: z.strictObject({
    variant: z.enum(["standard", "knee", "incline", "wall", ""]), reps: whole(...limits.reps).nullable(),
  }),
  lowerBody: z.strictObject({ variant: z.enum(["standard", ""]), reps: whole(...limits.reps).nullable() }),
  coreEndurance: z.strictObject({ variant: z.enum(["full", "incline", ""]), seconds: whole(...limits.seconds).nullable() }),
  cardio: z.strictObject({
    variant: z.enum(["standard", ""]), minutes: number(...limits.minutes).nullable(),
    endHeartRate: whole(...limits.endHeartRate).nullable(),
  }),
});

export const selfAssessmentParams = z.strictObject({ id });
export const selfAssessmentQuery = z.strictObject({ page: z.string().regex(/^[1-9][0-9]{0,3}$/).optional() });
/** Mỗi lần lưu là một bước. Cờ an toàn và kết quả luôn do máy chủ tính. */
export const selfAssessmentDraftRequest = z.discriminatedUnion("step", [
  z.strictObject({ step: z.literal(1), consent: z.strictObject({ allowDataStorage: z.literal(true) }), screening }),
  z.strictObject({ step: z.literal(2), profile, training }),
  z.strictObject({ step: z.literal(3), tests }),
]);

const draft = z.strictObject({
  id, step: whole(1, 4), consented: z.boolean(), testPermission: z.enum(["full_test", "modified_test", "hold_test"]),
  screening, profile, training, tests,
});
const range = z.strictObject({ min: z.number(), max: z.number() });
const lines = z.array(z.string());
const plan = z.strictObject({
  phase: z.string(), reasons: lines, trainingStatus: z.enum(["novice", "intermediate", "advanced"]),
  daysPerWeek: count, daysRange: range, split: z.string(), sessionTips: lines,
  sets: range, reps: range, rir: range, restSeconds: range, weeklySets: range,
  cardioMinutes: range, cardioIntensity: z.enum(["moderate", "moderate_with_intervals"]), cardioNote: z.string(),
  heartRate: z.strictObject({ moderate: range, vigorous: range }).nullable(),
  proteinPerKg: range, proteinPerDay: range.nullable(), energy: z.string(), nutritionCautions: lines,
  sleepHours: range, recoveryNotes: lines, steps: range,
  focus: z.array(z.strictObject({ metric, level, exercises: lines })).max(4),
});
const result = z.strictObject({
  level, metrics: z.array(z.strictObject({
    metric, exercise: z.string(), variant: z.string(), value: z.number(), vo2max: z.number().nullable(), level, note: z.string(),
  })).max(4),
  insights: z.array(z.strictObject({
    key: z.enum(["bmi", "waist", "waistHip", "restingHeartRate"]), label: z.string(), value: z.number(),
    status: z.enum(["underweight", "normal", "overweight", "obese_1", "obese_2", "elevated", "low", "high"]), message: z.string(),
  })).max(4),
  cautions: lines, references: lines,
  /** `null` khi phần sàng lọc cho thấy nên đi khám trước khi tập. */
  plan: plan.nullable(),
});
const completed = z.strictObject({ id, completedAt: z.iso.datetime(), result });

export const selfAssessmentResponse = successEnvelope(z.strictObject({
  canWrite: z.boolean(), consented: z.boolean(), draft: draft.nullable(), latest: completed.nullable(),
  retestDays: count, retestAt: z.iso.datetime().nullable(), retestEarly: z.boolean(),
}));
export const selfAssessmentDraftResponse = successEnvelope(draft);
export const selfAssessmentCompletedResponse = successEnvelope(completed);
export const selfAssessmentsResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: whole(1, 20), total: count, items: z.array(completed).max(20),
}));

export type SelfAssessmentDraftRequest = z.infer<typeof selfAssessmentDraftRequest>;
export type SelfAssessmentDraft = z.infer<typeof draft>;
export type SelfAssessmentCompleted = z.infer<typeof completed>;
export type SelfAssessmentResult = z.infer<typeof result>;
export type SelfAssessmentPlan = z.infer<typeof plan>;
export type SelfAssessment = z.infer<typeof selfAssessmentResponse>["data"];
