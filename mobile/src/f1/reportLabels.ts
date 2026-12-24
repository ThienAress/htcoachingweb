import type { F1PredictionStage, F1Report } from "@htcoaching/contracts";

export const phases: Record<NonNullable<F1Report["phase"]>, { level?: string; title: string }> = {
  pending_review: { title: "Cần xem xét thêm trước khi tập" },
  phase_1: { level: "Cấp độ 1", title: "Giai đoạn 1: Ổn định và sức bền nền (Stabilization Endurance)" },
  phase_2: { level: "Cấp độ 2", title: "Giai đoạn 2: Sức mạnh bền (Strength Endurance)" },
  phase_3: { level: "Cấp độ 2", title: "Giai đoạn 3: Phát triển cơ bắp (Muscular Development)" },
  phase_4: { level: "Cấp độ 2", title: "Giai đoạn 4: Sức mạnh tối đa (Maximal Strength)" },
  phase_5: { level: "Cấp độ 3", title: "Giai đoạn 5: Sức bật (Power)" },
};
/** Tên giai đoạn không kèm số, vì lộ trình của khách đánh số theo thứ tự tập chứ không theo khung NASM. */
export const phaseNames: Record<F1PredictionStage["phase"], string> = {
  phase_1: "Ổn định và sức bền nền (Stabilization Endurance)", phase_2: "Sức mạnh bền (Strength Endurance)",
  phase_3: "Phát triển cơ bắp (Hypertrophy)", phase_4: "Sức mạnh tối đa (Maximal Strength)", phase_5: "Sức bật (Power)",
};
export const measures: Record<F1PredictionStage["metrics"][number]["key"], readonly [label: string, unit: string]> = {
  weightKg: ["Cân nặng", " kg"], bodyFatPercent: ["Tỷ lệ mỡ cơ thể", "%"], bmi: ["BMI", ""], waistCm: ["Vòng eo", " cm"],
  hipCm: ["Vòng hông", " cm"], restingHeartRate: ["Nhịp tim nghỉ", " nhịp/phút"],
};
export const pains: Record<F1Report["pain"], string> = {
  none: "Không có", mild: "Mức nhẹ", moderate: "Mức trung bình", severe: "Mức nghiêm trọng",
};
export const charts: readonly (readonly [keyof F1Report["chart"], string])[] = [
  ["posture", "Tư thế"], ["strength", "Sức mạnh"], ["endurance", "Sức bền"], ["cardio", "Tim mạch"],
];
export const reviews: readonly (readonly [keyof F1Report["review"], string])[] = [
  ["health", "Sức khỏe"], ["physical", "Thể chất"], ["lifestyle", "Lối sống"], ["nutrition", "Dinh dưỡng"], ["risks", "Yếu tố rủi ro"],
];
