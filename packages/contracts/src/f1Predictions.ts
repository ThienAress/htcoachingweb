import { z } from "zod";
import { successEnvelope } from "./common.js";
import { f1ReportRequest } from "./f1Reports.js";
import { workoutParams } from "./workouts.js";

const lines = z.array(z.string());
const value = z.number().nullable();
const level = z.enum(["low", "below_average", "average", "good"]).nullable();

const metric = z.strictObject({
  key: z.enum(["weightKg", "bodyFatPercent", "bmi", "waistCm", "hipCm", "restingHeartRate"]),
  /** Số đo ban đầu và mức thay đổi so với ban đầu. */
  now: value, expected: z.number(), change: value,
  range: z.strictObject({ min: z.number(), max: z.number() }).nullable(),
});
export const f1PredictionStage = z.strictObject({
  order: z.int().positive(), phase: z.enum(["phase_1", "phase_2", "phase_3", "phase_4", "phase_5"]), weeks: z.number().nonnegative(),
  objective: z.string(), reason: z.string(), focus: lines, changes: lines, exit: lines,
  /** Lịch tập khi HLV tự thiết kế giai đoạn trên web. Bảy ngày từ thứ Hai. */
  schedule: z.strictObject({
    sessions: z.int().nonnegative(), minutes: value, method: z.string(), days: z.array(z.boolean()).length(7), note: z.string(),
  }).nullable(),
  metrics: z.array(metric), level, summary: z.string(),
});
const prediction = z.strictObject({
  id: workoutParams.shape.id, createdAt: z.iso.datetime(),
  /** Khảo sát, đánh giá hoặc phân tích đã đổi sau lần dự đoán này. */
  outdated: z.boolean(),
  /** Giai đoạn 1 do HLV tự thiết kế trên web. */
  designed: z.boolean(),
  /** Không tạo lại được trên app: HLV tự thiết kế, đã đổi cách dựng hoặc đã có đánh giá cuối giai đoạn. */
  locked: z.boolean(),
  /** Số giai đoạn sau giai đoạn 1 đã mở trên web. */
  laterStages: z.int().nonnegative(),
  goal: z.enum(["fat_loss", "weight_gain", "muscle_gain", "maintenance"]).nullable(), weightKg: value, bodyFatPercent: value, level,
  stages: z.array(f1PredictionStage),
  target: z.strictObject({
    weightKg: value, timeframe: z.string(), percent: z.number().min(0).max(100).nullable(), onTime: z.boolean().nullable(), summary: z.string(),
  }).nullable(),
});

export const f1PredictionResponse = successEnvelope(z.strictObject({
  /** Việc cần làm trước khi tạo được dự đoán. `review` là phân tích yêu cầu HLV xem xét thêm. */
  blocker: z.enum(["intake", "consent", "assessment", "report", "review"]).nullable(),
  /** Phân tích tự động cũ hơn khảo sát hoặc đánh giá. Vẫn dự đoán được nhưng nên phân tích lại trước. */
  reportOutdated: z.boolean(),
  prediction: prediction.nullable(),
}));
export const f1PredictionRequest = f1ReportRequest;

export type F1Prediction = z.infer<typeof prediction>;
export type F1PredictionStage = z.infer<typeof f1PredictionStage>;
export type F1PredictionState = z.infer<typeof f1PredictionResponse>["data"];
