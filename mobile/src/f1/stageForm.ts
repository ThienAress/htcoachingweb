import {
  f1DefaultTargets, f1Rating, f1ReviewMeasures, scoreF1Result, scoreF1Volume,
  type F1PhaseReviewForm, type F1PhaseReviewRequest, type F1Rating, type F1ResultMetric,
} from "@htcoaching/contracts";
import { invalidNumber, numberText, numberValue, type Numeric } from "../journal/numbers";
import { testNumbers } from "./assessmentForm";
import { signLabel } from "./stageLabels";

export type ReviewStep = 1 | 2 | 3 | 4;
type Retest = F1PhaseReviewForm["retests"][number];
type Sign = F1PhaseReviewRequest["squat"][number];
type Check = F1PhaseReviewRequest["checks"][number]["status"];
type Quality = F1PhaseReviewRequest["adherence"]["nutrition"];

const field = (label: string, min: number, max: number, unit: string, integer = false) => ({ label, min, max, unit, integer });
export const reviewNumbers = {
  weightKg: field("Cân nặng", 10, 300, "kg"), waistCm: field("Vòng eo", 30, 250, "cm"), hipCm: field("Vòng hông", 30, 250, "cm"),
  bodyFatPercent: field("Tỷ lệ mỡ", 2, 70, "%"), restingHeartRate: field("Nhịp tim nghỉ", 30, 220, "lần/phút", true),
  planned: field("Theo kế hoạch", 1, 400, "buổi", true), completed: field("Đã tập", 0, 400, "buổi", true),
} satisfies Record<string, Numeric & { unit: string }>;
export type ReviewNumber = keyof typeof reviewNumbers;

export const retestNumbers = {
  sets: testNumbers.sets, reps: { ...testNumbers.reps, max: 500 }, time: testNumbers.time,
  minutes: testNumbers.cardioCapacity, drop: testNumbers.recoveryHeartRate,
};
export type RetestNumber = keyof typeof retestNumbers;
/** Số giữ nguyên chữ HLV đang gõ. `level` chỉ dùng cho bài hệ thống không tự chấm được. */
export type RetestDraft = { sets: string; value: string; level: F1Rating | null };

export type ReviewValues = Record<ReviewNumber, string> & F1PhaseReviewRequest["safety"] & {
  measuredOn: string; nutrition: Quality | null; sleep: Quality | null;
  /** Ba mảng này cùng thứ tự với phiếu máy chủ gửi. */
  checks: (Check | null)[]; retests: RetestDraft[]; oldSigns: ("persists" | "resolved")[];
  newSigns: Pick<Sign, "view" | "label">[];
};
export type ReviewWork = { id: string; step: ReviewStep; form: F1PhaseReviewForm; values: ReviewValues; initial: ReviewValues };
export type Problems = Record<string, string>;

export const retestFields = ({ kind }: Retest): RetestNumber[] => kind === "manual" ? [] : kind === "reps" || kind === "time" ? ["sets", kind] : [kind];
export const retestValues = ({ sets, value }: RetestDraft): Record<RetestNumber, string> => ({ sets, reps: value, time: value, minutes: value, drop: value });
export const retestProblems = (item: Retest, draft: RetestDraft): Partial<Record<RetestNumber, string>> =>
  Object.fromEntries(retestFields(item).filter(name => invalidNumber(retestValues(draft)[name], retestNumbers[name])).map(name => [
    name, "Nhập số " + (retestNumbers[name].integer ? "nguyên " : "") + "từ 1 đến " + retestNumbers[name].max + ".",
  ]));

function retestResult(item: Retest, draft: RetestDraft) {
  const invalid = Object.keys(retestProblems(item, draft)).length > 0;
  const read = (name: RetestNumber) => invalid ? null : numberValue(retestValues(draft)[name], retestNumbers[name].integer);
  const { kind } = item;
  return kind === "reps" || kind === "time" ? { sets: read("sets"), value: read(kind) } : { sets: null, value: kind === "manual" ? null : read(kind) };
}
/** Máy chủ chấm lại bằng đúng cách này khi lưu. */
export function retestLevel(item: Retest, draft: RetestDraft): F1Rating | null {
  const { kind, metric, target } = item;
  if (kind === "manual") return draft.level;
  const { sets, value } = retestResult(item, draft);
  const score = kind === "reps" || kind === "time" ? scoreF1Volume({ mode: kind, sets, value, target: target ?? f1DefaultTargets[kind] })
    : scoreF1Result(metric as F1ResultMetric, value);
  return score === null ? null : f1Rating(score);
}
const touched = ({ sets, value, level }: RetestDraft) => !!sets.trim() || !!value.trim() || !!level;

const stepNumbers: Record<ReviewStep, readonly ReviewNumber[]> = { 1: f1ReviewMeasures, 2: ["planned", "completed"], 3: [], 4: [] };
const required: readonly ReviewNumber[] = ["weightKg", "planned", "completed"];
const read = (values: ReviewValues, name: ReviewNumber) => numberValue(values[name], reviewNumbers[name].integer);

export function reviewProblems({ form, values }: ReviewWork, step: ReviewStep): Problems {
  const found: Problems = {};
  for (const name of stepNumbers[step]) {
    const { label, min, max } = reviewNumbers[name];
    if (invalidNumber(values[name], reviewNumbers[name])) found[name] = label + " cần từ " + min + " đến " + max + ".";
    else if (required.includes(name) && read(values, name) === null) found[name] = "Vui lòng nhập " + label.toLowerCase() + ".";
  }
  if (step === 2) {
    if (!found.planned && !found.completed && read(values, "completed")! > read(values, "planned")! * 2) {
      found.completed = "Số buổi đã tập đang quá nhiều so với kế hoạch.";
    }
    if (!values.nutrition) found.nutrition = "Vui lòng chọn một mức.";
    if (!values.sleep) found.sleep = "Vui lòng chọn một mức.";
    values.checks.forEach((status, index) => { if (!status) found["check" + index] = "Vui lòng chọn khách làm được tới đâu."; });
  }
  if (step === 3) values.retests.forEach((draft, index) => {
    if (touched(draft) && !retestLevel(form.retests[index]!, draft)) found["retest" + index] = "Nhập đủ kết quả, hoặc để trống nếu chưa test lại.";
  });
  return found;
}

export function toReview({ form, values }: ReviewWork): F1PhaseReviewRequest {
  const number = (name: ReviewNumber) => read(values, name);
  return {
    revision: form.revision, measuredOn: values.measuredOn,
    actual: {
      weightKg: number("weightKg")!, waistCm: number("waistCm"), hipCm: number("hipCm"), bodyFatPercent: number("bodyFatPercent"),
      restingHeartRate: number("restingHeartRate"),
    },
    adherence: { planned: number("planned")!, completed: number("completed")!, nutrition: values.nutrition!, sleep: values.sleep! },
    checks: form.checks.map(({ text }, index) => ({ text, status: values.checks[index]! })),
    retests: form.retests.flatMap((item, index) => {
      const draft = values.retests[index]!;
      return touched(draft) ? [{ metric: item.metric, name: item.name, ...retestResult(item, draft), level: item.kind === "manual" ? draft.level : null }] : [];
    }),
    squat: [
      ...form.squat.filter(({ status }) => status !== "new")
        .map(({ view, key, label }, index) => ({ view, key, label: signLabel({ key, label }), status: values.oldSigns[index]! })),
      ...values.newSigns.map(sign => ({ ...sign, key: "", status: "new" as const })),
    ],
    safety: { newPain: values.newPain, newInjury: values.newInjury, warningSigns: values.warningSigns, note: values.note.trim() },
  };
}

export function openReview(id: string, form: F1PhaseReviewForm, today: string): ReviewWork {
  const { saved } = form;
  const values: ReviewValues = {
    measuredOn: saved?.measuredOn ?? today,
    ...Object.fromEntries(f1ReviewMeasures.map(key => [key, numberText(saved?.actual[key] ?? null)])) as Record<(typeof f1ReviewMeasures)[number], string>,
    planned: numberText(saved?.adherence.planned ?? form.planned), completed: numberText(saved?.adherence.completed ?? null),
    nutrition: saved?.adherence.nutrition ?? null, sleep: saved?.adherence.sleep ?? null,
    checks: form.checks.map(({ status }) => status),
    retests: form.retests.map(({ saved: done, kind }) =>
      ({ sets: numberText(done?.sets ?? null), value: numberText(done?.value ?? null), level: kind === "manual" ? done?.level ?? null : null })),
    oldSigns: form.squat.flatMap(({ status }) => status === "new" ? [] : [status]),
    newSigns: form.squat.flatMap(({ view, label, status }) => status === "new" ? [{ view, label }] : []),
    ...saved?.safety ?? { newPain: false, newInjury: false, warningSigns: false, note: "" },
  };
  return { id, step: 1, form, values, initial: values };
}
