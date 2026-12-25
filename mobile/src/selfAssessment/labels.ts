import type { SelfAssessmentDraft, SelfAssessmentPlan, SelfAssessmentResult } from "@htcoaching/contracts";

type Draft = SelfAssessmentDraft;
type Metric = SelfAssessmentResult["metrics"][number]["metric"];
type Options<T extends string> = readonly (readonly [Exclude<T, "">, string])[];
export type Level = NonNullable<SelfAssessmentResult["level"]>;

export const steps = ["Sàng lọc sức khỏe", "Thông tin cá nhân", "Tự kiểm tra thể lực"] as const;

export const genders: Options<Draft["profile"]["gender"]> = [["male", "Nam"], ["female", "Nữ"]];
export const stressLevels: Options<Draft["profile"]["stressLevel"]> = [
  ["low", "Thấp"], ["medium", "Trung bình"], ["high", "Cao"],
];
export const workActivities: Options<Draft["profile"]["workActivityLevel"]> = [
  ["sedentary", "Ngồi nhiều"], ["standing", "Đứng hoặc đi lại nhẹ"], ["active", "Vận động nhiều"], ["heavy_labor", "Lao động nặng"],
];
export const experiences: Options<Draft["training"]["trainingExperience"]> = [
  ["none", "Chưa từng tập"], ["beginner", "Dưới 6 tháng"], ["intermediate", "6 tháng đến 2 năm"], ["advanced", "Trên 2 năm"],
];
export const goals: Options<Draft["training"]["primaryGoal"]> = [
  ["fat_loss", "Giảm mỡ"], ["muscle_gain", "Tăng cơ"], ["weight_gain", "Tăng cân"], ["maintenance", "Duy trì"],
];
export const equipments: Options<Draft["training"]["equipment"]> = [
  ["none", "Không có dụng cụ"], ["home_basic", "Tạ đơn, dây kháng lực"], ["gym", "Phòng tập đầy đủ"],
];
export const trainingNow = [["yes", "Đang tập đều"], ["no", "Hiện chưa tập"]] as const;
export const painAreas: Options<Draft["screening"]["painLocation"][number]> = [
  ["neck", "Cổ"], ["shoulder", "Vai"], ["elbow_wrist", "Khuỷu tay, cổ tay"], ["upper_back", "Lưng trên"], ["lower_back", "Lưng dưới"],
  ["hip", "Hông"], ["knee", "Đầu gối"], ["ankle_foot", "Cổ chân, bàn chân"],
];
export const warningSigns: Options<Draft["screening"]["warningSigns"][number]> = [
  ["chest_pain", "Đau tức ngực khi vận động"], ["dizziness", "Chóng mặt hoặc ngất"], ["shortness_of_breath", "Khó thở bất thường"],
  ["radiating_pain", "Tê hoặc đau lan xuống tay chân"], ["balance_loss", "Mất thăng bằng"],
];
export const pushVariants: Options<Draft["tests"]["upperBodyPush"]["variant"]> = [
  ["standard", "Chuẩn"], ["knee", "Quỳ gối"], ["incline", "Tay đặt trên bục cao"], ["wall", "Chống tường"],
];
export const plankVariants: Options<Draft["tests"]["coreEndurance"]["variant"]> = [
  ["full", "Plank đầy đủ"], ["incline", "Tay đặt trên bục cao"],
];
export const variantLabels: Record<string, string> = { ...Object.fromEntries(pushVariants), ...Object.fromEntries(plankVariants) };

export const levels: readonly Level[] = ["needs_improvement", "fair", "good", "very_good", "excellent"];
export const levelLabels: Record<Level, string> = {
  needs_improvement: "Cần cải thiện", fair: "Trung bình", good: "Khá", very_good: "Tốt", excellent: "Xuất sắc",
};
export const metricLabels: Record<Metric, string> = {
  upperBodyPush: "Sức mạnh thân trên (Upper Body Push)", lowerBody: "Sức mạnh thân dưới (Lower Body)",
  coreEndurance: "Sức bền thân giữa (Core Endurance)", cardio: "Sức bền tim phổi (Cardio Capacity)",
};
export const metricUnits: Record<Metric, string> = { upperBodyPush: "lần", lowerBody: "lần", coreEndurance: "giây", cardio: "phút" };
export const trainingGroups: Record<SelfAssessmentPlan["trainingStatus"], string> = {
  novice: "Mới tập hoặc quay lại tập", intermediate: "Có kinh nghiệm", advanced: "Tập lâu năm",
};
export const intensities: Record<SelfAssessmentPlan["cardioIntensity"], string> = {
  moderate: "Vừa", moderate_with_intervals: "Vừa, có thể thêm quãng nhanh",
};
export const insightLabels: Record<SelfAssessmentResult["insights"][number]["status"], string> = {
  underweight: "Thấp", normal: "Bình thường", overweight: "Thừa cân", obese_1: "Béo phì độ 1", obese_2: "Béo phì độ 2",
  elevated: "Nguy cơ tăng", low: "Thấp", high: "Cao",
};
