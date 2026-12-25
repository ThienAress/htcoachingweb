import { z } from "zod";
import { f1AssessmentResponse } from "./f1Assessments.js";
import { successEnvelope } from "./common.js";
import { f1CustomerResponse, f1SurveySections } from "./f1Customers.js";
import { f1ReviewedStage } from "./f1PhaseReviews.js";
import { f1PredictionStage } from "./f1Predictions.js";

const { healthScreening, lifestyleNutrition, trainingProfileGoal, bodyMetrics } = f1SurveySections(false);
const { code, name, age, gender, occupation } = f1CustomerResponse.shape.data.shape;

const stage = z.strictObject({
  order: f1PredictionStage.shape.order,
  /** Null khi khách chưa có dự đoán, hoặc bản cũ trên web mở giai đoạn mà không lưu kế hoạch. */
  plan: f1PredictionStage.nullable(), designed: z.boolean(),
  /** Số đo và hồ sơ lúc bắt đầu giai đoạn. Giai đoạn 1 lấy từ khảo sát, các giai đoạn sau từ lần đánh giá trước đó. */
  body: bodyMetrics.extend({ bmi: z.number().nullable() }),
  profile: z.strictObject({ healthScreening, lifestyleNutrition, trainingProfileGoal }).nullable(),
  result: f1ReviewedStage.omit({ next: true }).nullable(),
});

/** Toàn bộ hồ sơ của một khách, đọc một lần. Chỉ gồm các giai đoạn đã mở. */
export const f1SummaryResponse = successEnvelope(z.strictObject({
  customer: z.strictObject({ code, name, age, gender, occupation }),
  stages: z.array(stage).min(1).max(21),
  assessment: f1AssessmentResponse.shape.data.shape.saved,
}));

export type F1Summary = z.infer<typeof f1SummaryResponse>["data"];
export type F1SummaryStage = F1Summary["stages"][number];
