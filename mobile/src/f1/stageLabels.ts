import type { F1PhaseReview, F1PhaseReviewRequest } from "@htcoaching/contracts";
import { squatViews } from "./assessmentLabels";

type Options<T extends string> = readonly (readonly [T, string])[];
type Adherence = F1PhaseReviewRequest["adherence"];
type Sign = F1PhaseReviewRequest["squat"][number];

export const reviewSteps = ["Số đo", "Mức tuân thủ", "Test lại", "Squat và an toàn"] as const;
export const goalSteps = ["Mục tiêu", "Sức khỏe", "Lối sống"] as const;
export const qualities: Options<Adherence["nutrition"]> = [["good", "Tốt"], ["fair", "Khá"], ["poor", "Chưa đạt"]];
export const checkResults: Options<F1PhaseReviewRequest["checks"][number]["status"]> = [["met", "Đạt"], ["partial", "Một phần"], ["not_met", "Chưa"]];
export const oldSigns: Options<"persists" | "resolved"> = [["persists", "Vẫn còn"], ["resolved", "Đã hết"]];

export const outcomes: Record<F1PhaseReview["decision"], { label: string; tone: "pass" | "draft" | "fail" }> = {
  advance: { label: "Đủ điều kiện chuyển giai đoạn", tone: "pass" }, extend: { label: "Kéo dài giai đoạn hiện tại", tone: "draft" },
  repeat: { label: "Lặp lại giai đoạn hiện tại", tone: "fail" }, coach_review: { label: "Cần bạn xem lại trước khi chuyển", tone: "fail" },
};
export const partLabels: Record<F1PhaseReview["parts"][number]["key"], string> = {
  sessions: "Tập đủ buổi", advice: "Làm theo lời khuyên", retest: "Kết quả test lại", ohsa: "Overhead Squat", body: "Chỉ số cơ thể",
};

const views = Object.keys(squatViews) as Sign["view"][];
export const signViews = views.map(view => ({ view, title: squatViews[view].title, options: squatViews[view].options as Options<string> }));
const signs = new Map(signViews.flatMap(({ options }) => options));
export const signLabel = ({ key, label }: Pick<Sign, "key" | "label">) => signs.get(key) ?? (label || "Biểu hiện khác");
