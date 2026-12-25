import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const gender = z.enum(["male", "female", "other"]);
const testPermission = z.enum(["full_test", "modified_test", "hold_test"]);

/** Bước khách đang chờ, máy chủ suy từ trạng thái giống danh sách trên web. */
const item = z.strictObject({
  id, code: z.string(), name: z.string(),
  stage: z.enum(["intake", "assessment", "report", "prediction", "done", "archived"]),
  readiness: z.enum(["pending", "ready", "caution", "hold"]),
});
const reason = z.strictObject({ label: z.string(), values: z.array(z.string()) });
/** `testPermission` và lý do chỉ có khi khảo sát mới nhất đã hoàn tất. */
const detail = item.extend({
  age: z.number(), gender, occupation: z.string(), phone: z.string(), email: z.string(),
  testPermission: testPermission.nullable(), holdReasons: z.array(reason), cautionReasons: z.array(reason),
});
/** Danh sách không nhận từ khóa tìm, để tên và số điện thoại khách không nằm trên đường dẫn. App tự lọc. */
export const f1CustomersResponse = successEnvelope(z.array(item).max(200));
export const f1CustomerResponse = successEnvelope(detail);
export const f1CustomerRequest = z.strictObject({
  fullName: z.string().trim().min(8).max(20), age: z.int().min(1).max(100), gender,
  occupation: z.string().trim().min(1).max(20), phone: z.string().regex(/^\d{10}$/),
  email: z.string().trim().toLowerCase().max(120).regex(/^[a-z0-9._%+-]+@gmail\.com$/),
});

const removed = z.strictObject({ id, purgeAt: z.iso.datetime() });
export const f1CustomerRemovedResponse = successEnvelope(removed);
export const deletedF1CustomersResponse = successEnvelope(z.array(removed.extend({ code: z.string(), name: z.string() })).max(200));

/** `strict` là giới hạn khi ghi. Khi đọc thì không chặn, vì khảo sát cũ trên web không giới hạn độ dài. */
export function f1SurveySections(strict: boolean) {
  const text = (max: number) => strict ? z.string().trim().max(max) : z.string();
  const number = (min: number, max: number) => (strict ? z.number().min(min).max(max) : z.number()).nullable();
  const whole = (min: number, max: number) => (strict ? z.int().min(min).max(max) : z.number()).nullable();
  const list = (max: number, count: number) => strict ? z.array(text(max).min(1)).max(count) : z.array(z.string());
  return {
    customerInfo: z.strictObject({
      fullName: text(80), age: whole(1, 100), gender: gender.nullable(), occupation: text(80), phone: text(20), email: text(120),
    }),
    healthScreening: z.strictObject({
      hasPainNow: z.boolean(), painLocation: list(80, 10), painLevel: strict ? z.int().min(0).max(10) : z.number(),
      injuries: text(500), currentConditions: text(500), surgeries: text(500), medications: text(500), doctorRestrictions: text(500),
      warningSigns: z.array(z.enum(["chest_pain", "dizziness", "shortness_of_breath", "radiating_pain", "balance_loss"])).max(5),
    }),
    lifestyleNutrition: z.strictObject({
      mealsPerDay: whole(1, 10), usuallyEatOut: z.boolean(), foodAllergies: text(500), drinkEnoughWater: z.boolean(),
      sleepHours: number(0, 24), stressLevel: z.enum(["low", "medium", "high"]).nullable(),
      workActivityLevel: z.enum(["sedentary", "standing", "active", "heavy_labor"]).nullable(),
    }),
    bodyMetrics: z.strictObject({
      heightCm: number(50, 250), weightKg: number(10, 300), bodyFatPercent: number(0, 80),
      waistCm: number(20, 250), hipCm: number(20, 250), restingHeartRate: number(20, 220),
    }),
    trainingProfileGoal: z.strictObject({
      currentlyTraining: z.boolean(), trainingDaysPerWeek: whole(0, 14), sessionDurationMinutes: whole(0, 600),
      sportsHistory: list(60, 20), trainingExperience: z.enum(["none", "beginner", "intermediate", "advanced"]).nullable(),
      breakDuration: text(60), primaryGoal: z.enum(["fat_loss", "weight_gain", "muscle_gain", "maintenance"]).nullable(),
      targetWeightKg: number(10, 300), targetTimeframe: text(60),
    }),
    consent: z.strictObject({ allowDataStorage: z.boolean(), allowMediaStorage: z.boolean(), allowAiAnalysis: z.boolean() }),
  };
}

const write = f1SurveySections(true);
/** `started` là đã có bản khảo sát, `submitted` là bản đó đã hoàn tất. */
export const f1IntakeResponse = successEnvelope(z.strictObject({
  started: z.boolean(), submitted: z.boolean(), step: z.int().min(1).max(6), ...f1SurveySections(false),
}));
/** Mỗi lần chỉ lưu đúng phần của bước đang mở, và cho phép còn thiếu. */
export const f1IntakeDraftRequest = z.discriminatedUnion("step", [
  z.strictObject({ step: z.literal(1), customerInfo: write.customerInfo }),
  z.strictObject({ step: z.literal(2), healthScreening: write.healthScreening }),
  z.strictObject({ step: z.literal(3), lifestyleNutrition: write.lifestyleNutrition }),
  z.strictObject({ step: z.literal(4), bodyMetrics: write.bodyMetrics }),
  z.strictObject({ step: z.literal(5), trainingProfileGoal: write.trainingProfileGoal }),
  z.strictObject({ step: z.literal(6), consent: write.consent }),
]);

/** Các mục phải có mới hoàn tất được. App dùng lại đúng câu này để báo ở từng ô. */
export const f1IntakeRequest = z.strictObject(write).superRefine((survey, context) => {
  const { customerInfo: info, bodyMetrics: body, trainingProfileGoal: goal, consent } = survey;
  const need = (missing: boolean, section: keyof typeof write, field: string, message: string) => {
    if (missing) context.addIssue({ code: "custom", path: [section, field], message });
  };
  need(!info.fullName, "customerInfo", "fullName", "Vui lòng nhập họ và tên.");
  need(info.age === null || info.age < 10, "customerInfo", "age", "Tuổi cần từ 10 đến 100.");
  need(!info.gender, "customerInfo", "gender", "Vui lòng chọn giới tính.");
  need(body.heightCm === null, "bodyMetrics", "heightCm", "Vui lòng nhập chiều cao.");
  need(body.weightKg === null, "bodyMetrics", "weightKg", "Vui lòng nhập cân nặng.");
  need(!goal.trainingExperience, "trainingProfileGoal", "trainingExperience", "Vui lòng chọn kinh nghiệm tập luyện.");
  need(!goal.primaryGoal, "trainingProfileGoal", "primaryGoal", "Vui lòng chọn mục tiêu chính.");
  if (goal.currentlyTraining) {
    need(!goal.trainingDaysPerWeek, "trainingProfileGoal", "trainingDaysPerWeek", "Khách đang tập thì cần nhập từ 1 đến 14 ngày.");
    need(!goal.sessionDurationMinutes, "trainingProfileGoal", "sessionDurationMinutes", "Khách đang tập thì cần nhập từ 1 đến 600 phút.");
  } else {
    need(!!goal.trainingExperience && goal.trainingExperience !== "none" && !goal.breakDuration,
      "trainingProfileGoal", "breakDuration", "Vui lòng nhập khách đã nghỉ tập bao lâu.");
  }
  need(!consent.allowDataStorage, "consent", "allowDataStorage", "Khách cần đồng ý lưu dữ liệu.");
  need(!consent.allowAiAnalysis, "consent", "allowAiAnalysis", "Khách cần đồng ý để hệ thống phân tích dữ liệu.");
});
export const f1TestPermissionRequest = z.strictObject({
  decision: z.enum(["keep_hold", "approve_modified_test", "approve_full_test"]), note: z.string().trim().max(1000),
});

export type F1CustomerItem = z.infer<typeof item>;
export type F1Customer = z.infer<typeof detail>;
export type F1CustomerRequest = z.infer<typeof f1CustomerRequest>;
export type DeletedF1Customer = z.infer<typeof deletedF1CustomersResponse>["data"][number];
export type F1Intake = z.infer<typeof f1IntakeResponse>["data"];
export type F1IntakeRequest = z.infer<typeof f1IntakeRequest>;
export type F1IntakeDraftRequest = z.infer<typeof f1IntakeDraftRequest>;
export type F1TestPermissionRequest = z.infer<typeof f1TestPermissionRequest>;
