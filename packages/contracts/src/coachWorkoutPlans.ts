import { z } from "zod";
import { successEnvelope } from "./common.js";
import { mealSearchQuery } from "./meals.js";
import { bookingCancelRequest, workoutParams, workoutPlanDetail } from "./workouts.js";

const { id } = workoutParams.shape;
const { dateKey, sections } = workoutPlanDetail.shape;
const { clientRequestId } = bookingCancelRequest.shape;
const mark = sections.element.shape.exercises.element.shape.setsAssessment;
const updatedAt = z.iso.datetime();
const text = (max: number) => z.string().trim().max(max);

/** Giáo án phía HLV có cả bản nháp. Khách chỉ thấy bản đã gửi hoặc đã hoàn thành. */
const summary = z.strictObject({
  id, client: z.strictObject({ id: id.nullable(), name: z.string().min(1) }), title: z.string(), dateKey,
  status: z.enum(["draft", "published", "completed"]), exerciseCount: z.int().nonnegative(),
  overallAssessment: z.string(),
});
const detail = summary.extend({
  trainerNote: z.string(), updatedAt, sections: z.array(sections.element.extend({ icon: z.string() })),
});
/** `search` chỉ tìm theo tên giáo án. Tìm theo khách thì gửi mã khách, không đưa tên khách lên đường dẫn. */
export const coachPlanQuery = mealSearchQuery.extend({ clientId: id.optional() });
export const coachPlansResponse = successEnvelope(z.strictObject({
  page: z.int().positive(), limit: z.int().min(1).max(50), total: z.int().nonnegative(), items: z.array(summary).max(50),
}));
export const coachPlanResponse = successEnvelope(detail);
export const coachPlanRemovedResponse = successEnvelope(z.strictObject({ id }));

const exercise = z.strictObject({
  name: text(160).min(1), sets: text(60), reps: text(60), tempo: text(60), duration: text(60), coachingTips: text(1000),
});
const content = z.strictObject({
  clientId: id, title: text(200).min(1), dateKey, trainerNote: text(500), status: z.enum(["draft", "published"]),
  sections: z.array(z.strictObject({
    name: text(100).min(1), icon: text(16), exercises: z.array(exercise).max(50),
  })).min(1).max(20),
});
type Content = z.infer<typeof content>;
const hasExercise = (plan: Content) => plan.status === "draft" || plan.sections.some(section => section.exercises.length > 0);
const needsExercise = { path: ["sections"], error: "Thêm ít nhất một bài tập trước khi gửi giáo án." };
export const coachPlanRequest = content.extend({ clientRequestId }).refine(hasExercise, needsExercise);
/** `updatedAt` là bản HLV đang xem, để không ghi đè thay đổi vừa lưu trên web hoặc máy khác. */
export const coachPlanEditRequest = content.extend({ updatedAt }).refine(hasExercise, needsExercise);
export const coachPlanCopyRequest = z.strictObject({ clientRequestId, dateKey });

const result = z.strictObject({
  setsAssessment: mark, repsAssessment: mark, tempoAssessment: mark, maxWeight: text(20), failReason: text(500),
});
const failed = (item: z.infer<typeof result>) =>
  [item.setsAssessment, item.repsAssessment, item.tempoAssessment].includes("fail");
/** `results` theo đúng thứ tự bài trong giáo án, từ phần đầu tới phần cuối. */
export const coachPlanAssessmentRequest = z.strictObject({
  updatedAt, status: z.enum(["published", "completed"]), overallAssessment: text(200), results: z.array(result).max(1000),
}).refine(plan => plan.status === "published" || plan.results.every(item => !failed(item) || !!item.failReason),
  { path: ["results"], error: "Hãy ghi lý do cho bài không đạt trước khi hoàn thành." });

export type CoachPlanSummary = z.infer<typeof summary>;
export type CoachPlan = z.infer<typeof detail>;
export type CoachPlanRequest = z.infer<typeof coachPlanRequest>;
export type CoachPlanEditRequest = z.infer<typeof coachPlanEditRequest>;
export type CoachPlanCopyRequest = z.infer<typeof coachPlanCopyRequest>;
export type CoachPlanAssessmentRequest = z.infer<typeof coachPlanAssessmentRequest>;
