import type { F1Customer, F1CustomerItem, F1Intake } from "@htcoaching/contracts";

const item: F1CustomerItem = { id: "a".repeat(24), code: "F1-0001", name: "Đặng Bảo Anh", stage: "intake", readiness: "pending" };
export const f1Customer: F1Customer = {
  ...item, age: 30, gender: "female", occupation: "Kế toán", phone: "0900000001", email: "bao.anh@gmail.com",
  testPermission: null, holdReasons: [], cautionReasons: [],
};
export const heldCustomer: F1Customer = {
  ...f1Customer, id: "b".repeat(24), code: "F1-0002", name: "Trần Minh Quân", stage: "assessment", readiness: "hold", gender: "male",
  testPermission: "hold_test", holdReasons: [{ label: "Dấu hiệu cảnh báo", values: ["Đau ngực", "Mất thăng bằng"] }],
  cautionReasons: [{ label: "Mức độ đau", values: ["6"] }],
};
export const emptyIntake: F1Intake = {
  started: false, submitted: false, step: 1,
  customerInfo: { fullName: f1Customer.name, age: 30, gender: "female", occupation: "Kế toán", phone: "0900000001", email: "bao.anh@gmail.com" },
  healthScreening: {
    hasPainNow: false, painLocation: [], painLevel: 0, injuries: "", currentConditions: "", surgeries: "", medications: "",
    doctorRestrictions: "", warningSigns: [],
  },
  lifestyleNutrition: {
    mealsPerDay: null, usuallyEatOut: false, foodAllergies: "", drinkEnoughWater: false, sleepHours: null, stressLevel: null, workActivityLevel: null,
  },
  bodyMetrics: { heightCm: null, weightKg: null, bodyFatPercent: null, waistCm: null, hipCm: null, restingHeartRate: null },
  trainingProfileGoal: {
    currentlyTraining: false, trainingDaysPerWeek: null, sessionDurationMinutes: null, sportsHistory: [], trainingExperience: null,
    breakDuration: "", primaryGoal: null, targetWeightKg: null, targetTimeframe: "",
  },
  consent: { allowDataStorage: false, allowMediaStorage: false, allowAiAnalysis: false },
};
export const doneIntake: F1Intake = {
  ...emptyIntake, started: true, submitted: true, step: 6,
  bodyMetrics: { ...emptyIntake.bodyMetrics, heightCm: 160, weightKg: 55.5 },
  trainingProfileGoal: {
    ...emptyIntake.trainingProfileGoal, trainingExperience: "beginner", breakDuration: "6 tháng", sportsHistory: ["Gym", "Boxing"], primaryGoal: "fat_loss",
  },
  consent: { allowDataStorage: true, allowMediaStorage: false, allowAiAnalysis: true },
};
