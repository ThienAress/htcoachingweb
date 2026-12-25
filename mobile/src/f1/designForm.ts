import {
  f1OverrideRanges, f1StageLimits, type F1StageDesign, type F1StageDesignRequest, type F1StageDesignState, type F1StageSuggestion,
} from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import type { Problems } from "./stageForm";

export type DesignStep = 1 | 2 | 3 | 4;
export type Metric = keyof F1StageDesign["overrides"];
export const contentParts = ["focus", "changes", "exit", "reason"] as const;
const systemParts = ["weeks", "objective", ...contentParts] as const;
type SystemText = Pick<F1StageDesign, "phase" | typeof systemParts[number]>;
type Open = NonNullable<F1StageDesignState["open"]>;
export type DesignWork = Omit<Open, "design"> & {
  id: string; step: DesignStep; requestId: string; values: F1StageDesign; initial: F1StageDesign;
  /** Phần hệ thống đã điền sẵn. Đổi giai đoạn thì điền lại những ô HLV chưa sửa. Bản đã lưu là của HLV nên để trống. */
  filled?: SystemText;
};
export const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
export const sessionsOf = ({ days }: Pick<F1StageDesign, "days">) => days.filter(Boolean).length;

export function openDesign(id: string, { design, ...open }: Open): DesignWork {
  return { ...open, id, step: 1, requestId: randomUUID(), values: design, initial: design, filled: open.saved ? undefined : design };
}

/** Sửa bất kỳ chỗ nào cũng đổi mã gửi, để lần gửi trước mất phản hồi không bị nhầm là đã lưu bản mới. */
export const changeDesign = (work: DesignWork, part: Partial<F1StageDesign>): DesignWork =>
  ({ ...work, requestId: randomUUID(), values: { ...work.values, ...part } });

export const systemContent = (suggestion: F1StageSuggestion) => Object.fromEntries(contentParts.map(key => [key, suggestion[key]])) as
  Pick<F1StageDesign, typeof contentParts[number]>;

/** Đổi giai đoạn thì thay gợi ý cũ bằng gợi ý mới, trừ những ô HLV đã tự sửa. */
export function refill(work: DesignWork, suggestion: F1StageSuggestion): DesignWork {
  const { filled, values } = work;
  if (!filled || values.phase !== suggestion.phase || filled.phase === suggestion.phase) return work;
  const [min, max] = f1StageLimits.weeks;
  const next: SystemText = {
    ...systemContent(suggestion), phase: suggestion.phase, objective: suggestion.objective, weeks: Math.min(max, Math.max(min, Math.round(suggestion.weeks))),
  };
  const part = Object.fromEntries(systemParts.filter(key => same(values[key], filled[key])).map(key => [key, next[key]]));
  return { ...changeDesign(work, part), filled: next };
}

const steps: Record<Metric, number> = { weightKg: 0.5, bmi: 0.1, waistCm: 0.5, hipCm: 0.5, bodyFatPercent: 0.5, restingHeartRate: 1 };
/** Bấm cộng trừ đi tới số tròn gần nhất rồi nhảy từng nấc, trong khoảng máy chủ cho phép. */
export function nudge(key: Metric, value: number, way: 1 | -1) {
  const at = value / steps[key];
  const next = way > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
  const [min, max] = f1OverrideRanges[key];
  return Math.min(max, Math.max(min, Math.round(next * steps[key] * 10) / 10));
}

const line = (text: string) => text.replace(/\s+/g, " ").trim();
export function toDesign({ requestId, order: stage, revision, values }: DesignWork): F1StageDesignRequest {
  const rows = (items: string[]) => items.map(line).filter(Boolean);
  return {
    requestId, stage, revision, design: {
      ...values, focus: rows(values.focus), changes: rows(values.changes), exit: rows(values.exit),
      objective: values.objective.trim(), reason: values.reason.trim(), note: values.note.trim(),
      method: values.split === "custom" ? line(values.method) : "",
    },
  };
}

export function designProblems({ values }: DesignWork, step: DesignStep): Problems {
  const problems: Problems = {};
  if (step !== 2) return problems;
  if (!sessionsOf(values)) problems.days = "Chọn ít nhất 1 buổi tập mỗi tuần.";
  if (values.split === "custom" && !values.method.trim()) problems.method = "Nhập tên phương pháp tập luyện.";
  return problems;
}
