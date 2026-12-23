import { expect, it } from "vitest";
import { f1CustomerRequest, f1IntakeDraftRequest, f1IntakeRequest, f1IntakeResponse, type F1IntakeRequest } from "../src/index.js";

const customer = { fullName: "Trần Bảo Anh", age: 30, gender: "female", occupation: "Kế toán", phone: "0912345678", email: "Anh@Gmail.com" };
const survey: F1IntakeRequest = {
  customerInfo: { fullName: "Trần Bảo Anh", age: 30, gender: "female", occupation: "", phone: "", email: "" },
  healthScreening: {
    hasPainNow: false, painLocation: [], painLevel: 0, injuries: "", currentConditions: "", surgeries: "", medications: "",
    doctorRestrictions: "", warningSigns: [],
  },
  lifestyleNutrition: {
    mealsPerDay: null, usuallyEatOut: false, foodAllergies: "", drinkEnoughWater: false, sleepHours: null, stressLevel: null, workActivityLevel: null,
  },
  bodyMetrics: { heightCm: 160, weightKg: 55.5, bodyFatPercent: null, waistCm: null, hipCm: null, restingHeartRate: null },
  trainingProfileGoal: {
    currentlyTraining: false, trainingDaysPerWeek: null, sessionDurationMinutes: null, sportsHistory: [], trainingExperience: "none",
    breakDuration: "", primaryGoal: "fat_loss", targetWeightKg: null, targetTimeframe: "",
  },
  consent: { allowDataStorage: true, allowMediaStorage: false, allowAiAnalysis: true },
};
const missing = (value: unknown) => f1IntakeRequest.safeParse(value).error?.issues.map(({ path }) => path.join(".")) ?? [];
const goal = (part: Partial<F1IntakeRequest["trainingProfileGoal"]>) =>
  ({ ...survey, trainingProfileGoal: { ...survey.trainingProfileGoal, ...part } });

it("tạo khách theo đúng luật của web và không nhận trường ngoài", () => {
  expect(f1CustomerRequest.parse(customer).email).toBe("anh@gmail.com");
  for (const part of [
    { fullName: "Bảo Anh" }, { fullName: "Nguyễn Hoàng Bảo Phương Anh" }, { age: 0 }, { age: 30.5 }, { gender: "" }, { occupation: " " },
    { phone: "09123" }, { phone: "0912 345 678" }, { email: "anh@example.com" }, { assignedTrainerId: "a".repeat(24) }, { source: "booking" },
  ]) expect(f1CustomerRequest.safeParse({ ...customer, ...part }).success, JSON.stringify(part)).toBe(false);
});

it("bản nháp chỉ nhận đúng phần của bước, cho phép còn thiếu", () => {
  const empty = { ...survey.bodyMetrics, heightCm: null, weightKg: null };
  expect(f1IntakeDraftRequest.safeParse({ step: 4, bodyMetrics: empty }).success).toBe(true);
  for (const body of [
    { step: 4, consent: survey.consent }, { step: 4, bodyMetrics: empty, consent: survey.consent }, { step: 7, bodyMetrics: empty },
    { step: 4, bodyMetrics: { ...empty, bmi: 20 } }, { step: 4, bodyMetrics: { ...empty, heightCm: 400 } },
    { step: 2, healthScreening: { ...survey.healthScreening, warningSigns: ["khac"] } },
  ]) expect(f1IntakeDraftRequest.safeParse(body).success, JSON.stringify(body)).toBe(false);
});

it("hoàn tất cần đủ mục bắt buộc, tùy khách đang tập hay đang nghỉ", () => {
  expect(missing(survey)).toEqual([]);
  expect(missing({ ...survey, customerInfo: { ...survey.customerInfo, fullName: " ", age: 9, gender: null } }))
    .toEqual(["customerInfo.fullName", "customerInfo.age", "customerInfo.gender"]);
  expect(missing({ ...survey, bodyMetrics: { ...survey.bodyMetrics, heightCm: null, weightKg: null } }))
    .toEqual(["bodyMetrics.heightCm", "bodyMetrics.weightKg"]);
  expect(missing(goal({ trainingExperience: null, primaryGoal: null })))
    .toEqual(["trainingProfileGoal.trainingExperience", "trainingProfileGoal.primaryGoal"]);
  expect(missing(goal({ trainingExperience: "beginner" }))).toEqual(["trainingProfileGoal.breakDuration"]);
  expect(missing(goal({ currentlyTraining: true, trainingExperience: "beginner", trainingDaysPerWeek: 0 })))
    .toEqual(["trainingProfileGoal.trainingDaysPerWeek", "trainingProfileGoal.sessionDurationMinutes"]);
  expect(missing({ ...survey, consent: { allowDataStorage: false, allowMediaStorage: true, allowAiAnalysis: false } }))
    .toEqual(["consent.allowDataStorage", "consent.allowAiAnalysis"]);
});

it("vẫn đọc được khảo sát cũ có nội dung dài hơn giới hạn ghi", () => {
  const old = { ...survey, healthScreening: { ...survey.healthScreening, injuries: "a".repeat(2000) } };
  expect(f1IntakeResponse.safeParse({ success: true, data: { ...old, started: true, submitted: true, step: 6 } }).success).toBe(true);
  expect(missing(old)).toEqual(["healthScreening.injuries"]);
});
