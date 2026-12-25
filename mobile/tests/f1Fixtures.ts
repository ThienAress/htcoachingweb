import type { F1Assessment, F1Customer, F1CustomerItem, F1Intake, F1Prediction, F1Report } from "@htcoaching/contracts";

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
export const readyCustomer: F1Customer = { ...f1Customer, stage: "assessment", readiness: "ready", testPermission: "full_test" };
const guide = { reason: "Chọn bài dễ kiểm soát trước.", dosage: "2-3 hiệp x 8-10 reps", easy: ["Wall Push-Up", "Incline Push-Up"], standard: ["Push-Up"], advanced: ["Bench Press"] };
export const emptyAssessment: F1Assessment = {
  permission: "full_test", restingHeartRate: 60, warnings: ["Giấc ngủ đang thấp, nên giảm khối lượng tập đầu vào."], rationale: [],
  guides: {
    upperBodyPush: guide, upperBodyPull: guide, lowerBody: guide, coreStrength: guide, muscularEndurance: guide, coreEndurance: guide,
    cardioCapacity: { ...guide, easy: ["Treadmill Walk"] }, recoveryHeartRate: { ...guide, easy: [], standard: ["3-Min Step Test"], advanced: [] },
  },
  saved: null,
};
const graded = { score: 7, level: "average" as const };
const push = { name: "Wall Push-Up", tier: "easy" as const, notes: "", mode: "reps" as const, sets: 3, value: 10, target: { setsMin: 2, setsMax: 3, valueMin: 8, valueMax: 10 } };
const run = { name: "Treadmill Walk", tier: "easy" as const, notes: "", result: 30 };
const unseen = { normal: false, signs: [] };
export const savedAssessment: F1Assessment = {
  ...emptyAssessment,
  saved: {
    revision: "2026-12-20T03:00:00.000Z", level: "average", notes: "Vai trái yếu hơn",
    posture: { feetAnkles: "normal", knees: "normal", lphc: "normal", shouldersThoracic: "rounded_shoulders", headNeck: "normal" },
    overheadSquat: { anterior: { normal: true, signs: [] }, lateral: { normal: false, signs: ["low_back_arch"] }, posterior: unseen },
    metrics: {
      upperBodyPush: { ...graded, tests: [push] }, upperBodyPull: { ...graded, tests: [push] }, lowerBody: { ...graded, tests: [] },
      coreStrength: { ...graded, tests: [push] }, muscularEndurance: { ...graded, tests: [push] }, coreEndurance: { ...graded, tests: [push] },
      cardioCapacity: { ...graded, tests: [run] }, recoveryHeartRate: { ...graded, tests: [run] },
    },
  },
};
export const f1Prediction: F1Prediction = {
  id: "e".repeat(24), createdAt: "2026-12-21T03:00:00.000Z", outdated: false, designed: false, locked: false, laterStages: 0,
  goal: "fat_loss", weightKg: 70, bodyFatPercent: null, level: "below_average",
  target: { weightKg: 62, timeframe: "3 tháng", percent: 55, onTime: false, summary: "Hết lộ trình dự kiến (14 tuần), khách đạt khoảng 55%." },
  stages: [
    {
      order: 1, phase: "phase_1", weeks: 6, objective: "Xây lại nền vận động an toàn.", reason: "Khách còn lỗi chuyển động cần chỉnh trước.",
      focus: ["Tăng khả năng ổn định cơ thể"], changes: ["Tư thế ổn hơn"], exit: ["Ít bù trừ hơn"], schedule: null, level: "average",
      summary: "Cơ thể gọn lại nhẹ.",
      metrics: [
        { key: "weightKg", now: 70, expected: 68.2, change: -1.8, range: { min: 67.8, max: 68.7 } },
        { key: "restingHeartRate", now: 78, expected: 78, change: 0, range: null },
      ],
    },
    {
      order: 2, phase: "phase_2", weeks: 8, objective: "Tăng dần sức mạnh bền.", reason: "", focus: [], changes: ["Vóc dáng gọn hơn"], exit: [],
      schedule: null, level: "good", summary: "", metrics: [{ key: "weightKg", now: 70, expected: 65.6, change: -4.4, range: null }],
    },
  ],
};
export const f1Report: F1Report = {
  id: "d".repeat(24), createdAt: "2026-12-20T03:00:00.000Z", outdated: false, readiness: "ready", pain: "none", goal: "fat_loss", level: "average",
  phase: "phase_1", headline: "Khách phù hợp bắt đầu từ Cấp độ 1.", conclusion: "Khách đang ở mức trung bình, mục tiêu chính là giảm mỡ.",
  reasons: ["Còn lỗi chuyển động cần chỉnh trước khi tăng tải."], plan: ["Mỗi buổi bắt đầu bằng phần khởi động hiệu chỉnh."],
  cautions: ["Nhịp thực hiện nên chậm, tải vừa phải."], chart: { posture: 8, strength: 6.5, endurance: 5, cardio: null },
  highlights: ["Võng thắt lưng"], priorities: ["Tăng kiểm soát cơ lõi"],
  review: { health: ["Không có dấu hiệu đau rõ rệt."], physical: ["Đã có nền cơ bản."], lifestyle: [], nutrition: ["Uống nước tương đối đủ."], risks: [] },
  evidence: [{ label: "Sức mạnh cơ lõi (Core)", entries: [{ name: "Plank", note: "Mức tiêu chuẩn", result: "Trung bình", score: 6.5 }] }],
};
