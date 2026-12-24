import { z } from "zod";
import { successEnvelope } from "./common.js";
import { f1SurveySections } from "./f1Customers.js";
import { f1PredictionStage } from "./f1Predictions.js";
import { f1Metrics } from "./f1Scoring.js";
import { todayParams } from "./today.js";
import { workoutParams } from "./workouts.js";

const { dateKey } = todayParams.shape;
const lines = z.array(z.string());
const number = z.number().nullable();
const rating = z.enum(["low", "below_average", "average", "good"]);
const quality = z.enum(["good", "fair", "poor"]);
const check = z.enum(["met", "partial", "not_met"]);
const view = z.enum(["anterior", "lateral", "posterior"]);
const { order, phase } = f1PredictionStage.shape;
export const f1ReviewMeasures = ["weightKg", "waistCm", "hipCm", "bodyFatPercent", "restingHeartRate"] as const;

/** Số đo và mức tuân thủ HLV ghi. Khi đọc thì không chặn khoảng, vì bản cũ trên web có thể rộng hơn. */
function entries(strict: boolean) {
  const value = (min: number, max: number) => strict ? z.number().min(min).max(max) : z.number();
  const whole = (min: number, max: number) => strict ? z.int().min(min).max(max) : z.number();
  return {
    measuredOn: dateKey,
    actual: z.strictObject({
      weightKg: value(10, 300), waistCm: value(30, 250).nullable(), hipCm: value(30, 250).nullable(),
      bodyFatPercent: value(2, 70).nullable(), restingHeartRate: whole(30, 220).nullable(),
    }),
    adherence: z.strictObject({ planned: whole(1, 400), completed: whole(0, 400), nutrition: quality, sleep: quality }),
    safety: z.strictObject({
      newPain: z.boolean(), newInjury: z.boolean(), warningSigns: z.boolean(), note: strict ? z.string().trim().max(200) : z.string(),
    }),
  };
}
const write = entries(true);
const saved = entries(false);
const revision = z.iso.datetime();
const count = number;

/** Phiếu đánh giá của một giai đoạn: những gì cần kiểm lại, kèm phần đã ghi nếu đang sửa. */
const form = z.strictObject({
  order, phase, weeks: z.number().nonnegative(), revision: revision.nullable(), heightCm: number, planned: z.int().positive(),
  /** Số đo lúc bắt đầu giai đoạn. */
  start: z.strictObject(Object.fromEntries(f1ReviewMeasures.map(key => [key, number])) as Record<(typeof f1ReviewMeasures)[number], typeof number>),
  checks: z.array(z.strictObject({ text: z.string(), status: check.nullable() })),
  /** `minutes` và `drop` nhập một kết quả, `reps` và `time` nhập hiệp và số mỗi hiệp, `manual` là HLV tự chọn mức. */
  retests: z.array(z.strictObject({
    metric: z.enum(f1Metrics), name: z.string(), tier: z.enum(["easy", "standard", "advanced"]).nullable(),
    kind: z.enum(["reps", "time", "minutes", "drop", "manual"]),
    target: z.strictObject({ setsMin: z.number(), setsMax: z.number(), valueMin: z.number(), valueMax: z.number() }).nullable(),
    before: z.strictObject({ sets: count, value: count, level: rating.nullable() }),
    saved: z.strictObject({ sets: count, value: count, level: rating.nullable() }).nullable(),
  })),
  /** `label` trống thì `key` là mã biểu hiện, app tự đổi sang tiếng Việt. */
  squat: z.array(z.strictObject({ view, key: z.string(), label: z.string(), status: z.enum(["persists", "resolved", "new"]) })),
  saved: z.strictObject(saved).nullable(),
});

export const f1ReviewedStage = z.strictObject({
  order, phase, weeks: z.number().nonnegative(), measuredOn: dateKey, score: z.number().min(0).max(100),
  decision: z.enum(["advance", "extend", "repeat", "coach_review"]),
  parts: z.array(z.strictObject({ key: z.enum(["sessions", "advice", "retest", "ohsa", "body"]), points: number, max: number })),
  warnings: lines, safetyNote: z.string(), gaps: z.array(z.strictObject({ text: z.string(), points: z.number() })),
  /** Điểm còn thiếu để tới mốc chuyển giai đoạn 80% và mốc tốt 90%. */
  to80: z.number(), to90: z.number(),
  measures: z.array(z.strictObject({ key: f1PredictionStage.shape.metrics.element.shape.key, start: number, expected: number, actual: number })),
  /** Giai đoạn kế tiếp, chỉ có sau khi HLV đã cập nhật mục tiêu. `designed` là HLV tự thiết kế trên web. */
  next: z.strictObject({ designed: z.boolean(), carry: lines, stage: f1PredictionStage }).nullable(),
});

const { healthScreening, lifestyleNutrition, trainingProfileGoal } = f1SurveySections(true);
const read = f1SurveySections(false);
/** Không hỏi lại lịch sử tập cũ, máy chủ giữ nguyên phần đó. */
const past = { sportsHistory: true, trainingExperience: true, breakDuration: true } as const;

export const f1PhaseReviewsResponse = successEnvelope(z.strictObject({
  /** `prediction` là chưa có dự đoán, `sources` là khảo sát, đánh giá hoặc phân tích gốc của lộ trình không còn. */
  blocker: z.enum(["prediction", "sources"]).nullable(),
  /** Khách theo cách HLV tự thiết kế, giai đoạn kế tiếp thiết kế trên web. */
  designOnWeb: z.boolean(),
  reviews: z.array(f1ReviewedStage).max(20),
  /** Phiếu của lần đánh giá gần nhất để sửa, và của giai đoạn kế tiếp để nhập mới. */
  edit: form.nullable(), next: form.nullable(),
  /** Mục tiêu cần cập nhật để mở giai đoạn `order`. */
  goals: z.strictObject({
    order, revision, confirmed: z.boolean(), healthScreening: read.healthScreening, lifestyleNutrition: read.lifestyleNutrition,
    trainingProfileGoal: read.trainingProfileGoal.omit(past),
  }).nullable(),
}));

export const f1PhaseReviewParams = z.strictObject({ id: workoutParams.shape.id, stage: z.string().regex(/^([1-9]|1\d|20)$/) });
/** Điểm, mức của từng bài và đề xuất giai đoạn kế tiếp luôn do máy chủ tính. `revision` null khi giai đoạn chưa được đánh giá. */
export const f1PhaseReviewRequest = z.strictObject({
  revision: revision.nullable(), ...write,
  checks: z.array(z.strictObject({ text: z.string().min(1).max(300), status: check })).max(10),
  /** Chỉ gửi bài khách đã test lại. `level` chỉ dùng cho bài `manual`. */
  retests: z.array(z.strictObject({
    metric: z.enum(f1Metrics), name: z.string().min(1).max(80), sets: z.int().min(1).max(20).nullable(),
    value: z.number().min(1).max(7200).nullable(), level: rating.nullable(),
  })).max(24),
  squat: z.array(z.strictObject({
    view, key: z.string().max(100), label: z.string().trim().min(1).max(100), status: z.enum(["persists", "resolved", "new"]),
  })).max(24),
}).refine(({ adherence: { planned, completed } }) => completed <= planned * 2, { path: ["adherence", "completed"] });

export const f1StageGoalsRequest = z.strictObject({
  revision, healthScreening: healthScreening.extend({ painLocation: z.array(z.string().trim().min(1).max(60)).max(10) }),
  lifestyleNutrition, trainingProfileGoal: trainingProfileGoal.omit(past),
}).superRefine(({ trainingProfileGoal: goal }, context) => {
  const need = (missing: boolean, field: string, message: string) => {
    if (missing) context.addIssue({ code: "custom", path: ["trainingProfileGoal", field], message });
  };
  need(!goal.primaryGoal, "primaryGoal", "Vui lòng chọn mục tiêu chính.");
  if (!goal.currentlyTraining) return;
  need(!goal.trainingDaysPerWeek, "trainingDaysPerWeek", "Khách đang tập thì cần nhập từ 1 đến 14 ngày.");
  need(!goal.sessionDurationMinutes, "sessionDurationMinutes", "Khách đang tập thì cần nhập từ 1 đến 600 phút.");
});

export type F1PhaseReviews = z.infer<typeof f1PhaseReviewsResponse>["data"];
export type F1PhaseReview = z.infer<typeof f1ReviewedStage>;
export type F1PhaseReviewForm = z.infer<typeof form>;
export type F1PhaseReviewRequest = z.infer<typeof f1PhaseReviewRequest>;
export type F1StageGoals = NonNullable<F1PhaseReviews["goals"]>;
export type F1StageGoalsRequest = z.infer<typeof f1StageGoalsRequest>;
