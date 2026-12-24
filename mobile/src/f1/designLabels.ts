import type { F1StageDesign } from "@htcoaching/contracts";

export const designSteps = ["Giai đoạn", "Lịch tập", "Nội dung", "Số dự kiến"] as const;
export const phaseGuides: Record<F1StageDesign["phase"], string> = {
  phase_1: "Tập chậm, nhiều lần lặp, tải nhẹ để khớp ổn định và tư thế chuẩn trước khi tăng tải.",
  phase_2: "Ghép một bài sức mạnh với một bài ổn định cùng nhóm cơ, tăng tải vừa phải mà vẫn giữ form.",
  phase_3: "Nhiều hiệp, tải trung bình đến nặng để cơ phát triển. Cần nền kỹ thuật và hồi phục tốt.",
  phase_4: "Tải nặng, ít lần lặp, nghỉ dài. Chỉ hợp khi kỹ thuật đã vững.",
  phase_5: "Kết hợp bài nặng với bài tốc độ. Dành cho mục tiêu thể thao.",
};
export const splits: readonly (readonly [F1StageDesign["split"], string])[] = [
  ["full_body", "Full Body Workout"], ["upper_lower", "Upper / Lower"], ["push_pull", "Push / Pull"], ["push_pull_legs", "Push–Pull–Legs (PPL)"], ["custom", "Tự đặt"],
];
/** Tên ngắn để nhìn, tên đủ để máy đọc màn hình đọc. */
export const weekDays: readonly (readonly [short: string, full: string])[] = [
  ["T2", "Thứ Hai"], ["T3", "Thứ Ba"], ["T4", "Thứ Tư"], ["T5", "Thứ Năm"], ["T6", "Thứ Sáu"], ["T7", "Thứ Bảy"], ["CN", "Chủ nhật"],
];
