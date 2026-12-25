import type { F1Customer, F1CustomerItem, F1Intake, F1TestPermissionRequest } from "@htcoaching/contracts";

type Options<T extends string | null> = readonly (readonly [NonNullable<T>, string])[];
type Training = F1Intake["trainingProfileGoal"];
type Lifestyle = F1Intake["lifestyleNutrition"];

export const stages: Record<F1CustomerItem["stage"], string> = {
  intake: "Khảo sát", assessment: "Đánh giá thể chất", report: "Phân tích tự động", prediction: "Dự đoán",
  done: "Đã hoàn thành", archived: "Đã lưu trữ",
};
export const readiness = {
  pending: { label: "Đang chờ", tone: "draft" }, ready: { label: "Sẵn sàng", tone: "pass" },
  caution: { label: "Chú ý", tone: "fail" }, hold: { label: "Tạm hoãn", tone: "fail" },
} as const satisfies Record<F1CustomerItem["readiness"], object>;
export const permissions: Record<NonNullable<F1Customer["testPermission"]>, string> = {
  full_test: "Đánh giá đầy đủ", modified_test: "Đánh giá có điều chỉnh", hold_test: "Hoãn đánh giá",
};
export const decisions: Options<F1TestPermissionRequest["decision"]> = [
  ["keep_hold", "Giữ hoãn đánh giá"], ["approve_modified_test", "Duyệt test điều chỉnh"], ["approve_full_test", "Duyệt test đầy đủ"],
];

export const surveySteps = [
  "Thông tin", "Sức khỏe", "Lối sống", "Chỉ số cơ thể", "Tập luyện và mục tiêu", "Đồng ý",
] as const;
export const genders: Options<F1Customer["gender"]> = [["male", "Nam"], ["female", "Nữ"], ["other", "Khác"]];
export const genderLabels = Object.fromEntries(genders) as Record<F1Customer["gender"], string>;
export const warningSigns: Options<F1Intake["healthScreening"]["warningSigns"][number]> = [
  ["chest_pain", "Đau ngực"], ["dizziness", "Chóng mặt"], ["shortness_of_breath", "Khó thở bất thường"],
  ["radiating_pain", "Tê lan"], ["balance_loss", "Mất thăng bằng"],
];
export const stressLevels: Options<Lifestyle["stressLevel"]> = [["low", "Thấp"], ["medium", "Vừa"], ["high", "Cao"]];
export const workLevels: Options<Lifestyle["workActivityLevel"]> = [
  ["sedentary", "Ngồi nhiều"], ["standing", "Đứng nhiều"], ["active", "Di chuyển nhiều"], ["heavy_labor", "Lao động nặng"],
];
export const experiences: Options<Training["trainingExperience"]> = [
  ["none", "Chưa từng tập"], ["beginner", "Mới"], ["intermediate", "Trung bình"], ["advanced", "Lâu năm"],
];
export const goals: Options<Training["primaryGoal"]> = [
  ["fat_loss", "Giảm mỡ"], ["weight_gain", "Tăng cân"], ["muscle_gain", "Tăng cơ"], ["maintenance", "Duy trì"],
];
