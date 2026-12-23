import {
  f1DefaultTargets, f1Metrics, f1ResultMetrics, f1VolumeMetrics, gradeF1Metric, gradeF1Overall, scoreF1Result, scoreF1Volume,
  type F1Assessment, type F1AssessmentRequest, type F1Metric, type F1Rating, type F1ResultMetric, type F1Target, type F1TestMode, type F1Tier,
} from "@htcoaching/contracts";
import { invalidNumber, numberText, numberValue, type Numeric } from "../journal/numbers";
import { metricLabels } from "./assessmentLabels";

export type AssessmentStep = 1 | 2 | 3 | 4 | 5 | 6;
export const metricSteps = {
  3: f1VolumeMetrics.slice(0, 4), 4: f1VolumeMetrics.slice(4), 5: f1ResultMetrics,
} satisfies Partial<Record<AssessmentStep, readonly F1Metric[]>>;

const field = (label: string, max: number, unit: string, integer = true) => ({ label, min: 1, max, unit, integer });
export const testNumbers = {
  sets: field("Số hiệp", 20, "hiệp"), reps: field("Mỗi hiệp", 1000, "lần"), time: field("Mỗi hiệp", 3600, "giây"),
  cardioCapacity: field("Thời gian duy trì", 600, "phút", false), recoveryHeartRate: field("Nhịp tim giảm sau 1 phút", 200, "nhịp", false),
} satisfies Record<string, Numeric & { unit: string }>;
export type TestNumber = keyof typeof testNumbers;

/** `tier` null là bài riêng của HLV. Số giữ nguyên chữ HLV đang gõ. */
export type TestDraft = { name: string; tier: F1Tier | null; notes: string; mode: F1TestMode | null; sets: string; value: string; result: string };
export type Targets = Record<F1TestMode, F1Target>;
type MetricDraft = { tests: TestDraft[]; targets: Targets };
export type AssessmentValues = {
  posture: NonNullable<F1Assessment["saved"]>["posture"]; squat: F1AssessmentRequest["overheadSquat"];
  metrics: Record<F1Metric, MetricDraft>; notes: string;
};
export type AssessmentWork = { id: string; name: string; step: AssessmentStep; sheet: F1Assessment; values: AssessmentValues; initial: AssessmentValues };

export const isResult = (metric: F1Metric): metric is F1ResultMetric => metric in testNumbers;
export const emptyTest = (name: string, tier: F1Tier | null): TestDraft => ({ name, tier, notes: "", mode: null, sets: "", value: "", result: "" });
export const testFields = (metric: F1Metric, { mode }: TestDraft): TestNumber[] => isResult(metric) ? [metric] : mode ? ["sets", mode] : [];
export const testValues = ({ sets, value, result }: TestDraft): Record<TestNumber, string> =>
  ({ sets, reps: value, time: value, cardioCapacity: result, recoveryHeartRate: result });

export function testProblems(metric: F1Metric, test: TestDraft) {
  const values = testValues(test);
  return Object.fromEntries(testFields(metric, test).filter(name => invalidNumber(values[name], testNumbers[name])).map(name => [
    name, "Nhập số " + (testNumbers[name].integer ? "nguyên " : "") + "từ 1 đến " + testNumbers[name].max + ".",
  ])) as Partial<Record<TestNumber, string>>;
}

function parsed(metric: F1Metric, test: TestDraft, name: TestNumber) {
  return testFields(metric, test).includes(name) && !testProblems(metric, test)[name]
    ? numberValue(testValues(test)[name], testNumbers[name].integer) : null;
}

export function testScore(metric: F1Metric, test: TestDraft, targets: Targets) {
  if (isResult(metric)) return scoreF1Result(metric, parsed(metric, test, metric));
  const { mode } = test;
  return mode && scoreF1Volume({ mode, sets: parsed(metric, test, "sets"), value: parsed(metric, test, mode), target: targets[mode] });
}

/** Mục không có bài nào thì lấy mức web đã lưu từ trước, nếu có. */
export function metricGrade({ values, sheet }: AssessmentWork, metric: F1Metric): { score: number | null; level: F1Rating | null } {
  const { tests, targets } = values.metrics[metric];
  if (!tests.length) return sheet.saved?.metrics[metric] ?? { score: null, level: null };
  return gradeF1Metric(tests.map(test => ({ tier: test.tier, score: testScore(metric, test, targets) })));
}

export const overallGrade = (work: AssessmentWork) => gradeF1Overall({
  scores: f1Metrics.map(metric => metricGrade(work, metric).score), posture: work.values.posture, overheadSquat: work.values.squat,
  restingHeartRate: work.sheet.restingHeartRate,
});

/** Những mục phải có mới lưu được, giống web. Overhead Squat không bắt buộc. */
export function missingParts(work: AssessmentWork): { step: AssessmentStep; text: string }[] {
  const postures = Object.values(work.values.posture).filter(value => !value).length;
  return [
    ...postures ? [{ step: 1 as const, text: "Tư thế tĩnh còn " + postures + " mục chưa chọn" }] : [],
    ...([3, 4, 5] as const).flatMap(step => metricSteps[step].filter(metric => !metricGrade(work, metric).level)
      .map(metric => ({ step, text: metricLabels[metric] + " chưa có kết quả" }))),
  ];
}

export function invalidMetric({ values }: AssessmentWork, step: AssessmentStep) {
  const metrics: readonly F1Metric[] = step === 3 || step === 4 || step === 5 ? metricSteps[step] : [];
  return metrics.some(metric => values.metrics[metric].tests.some(test => Object.keys(testProblems(metric, test)).length > 0));
}

export function toAssessment({ values: { posture, squat, metrics, notes }, sheet }: AssessmentWork): F1AssessmentRequest {
  const tests = Object.fromEntries(f1Metrics.map(metric => [metric, metrics[metric].tests.map(test => {
    const base = { name: test.name, tier: test.tier, notes: test.notes.trim() };
    if (isResult(metric)) return { ...base, result: parsed(metric, test, metric) };
    const { mode } = test;
    return {
      ...base, mode, sets: mode && parsed(metric, test, "sets"), value: mode && parsed(metric, test, mode), target: mode && metrics[metric].targets[mode],
    };
  })])) as F1AssessmentRequest["metrics"];
  return {
    revision: sheet.saved?.revision ?? null, posture: posture as F1AssessmentRequest["posture"], overheadSquat: squat, metrics: tests, notes: notes.trim(),
  };
}

function metricDraft(sheet: F1Assessment, metric: F1Metric): MetricDraft {
  const targets = { ...f1DefaultTargets };
  const tests = (sheet.saved?.metrics[metric].tests ?? []).map(test => {
    const draft = { ...emptyTest(test.name, test.tier), notes: test.notes };
    if ("result" in test) return { ...draft, result: numberText(test.result) };
    // Mỗi mục chỉ có một chuẩn cho mỗi cách ghi, giống web.
    if (test.mode && test.target) targets[test.mode] = test.target;
    return { ...draft, mode: test.mode, sets: numberText(test.sets), value: numberText(test.value) };
  });
  return { tests, targets };
}

export function openAssessment(id: string, name: string, sheet: F1Assessment): AssessmentWork {
  const empty = { normal: false, signs: [] };
  const values: AssessmentValues = {
    posture: sheet.saved?.posture ?? { feetAnkles: null, knees: null, lphc: null, shouldersThoracic: null, headNeck: null },
    squat: sheet.saved?.overheadSquat ?? { anterior: empty, lateral: empty, posterior: empty },
    metrics: Object.fromEntries(f1Metrics.map(metric => [metric, metricDraft(sheet, metric)])) as AssessmentValues["metrics"],
    notes: sheet.saved?.notes ?? "",
  };
  return { id, name, step: 1, sheet, values, initial: values };
}

const range = (min: number, max: number) => min === max ? String(min) : min + "–" + max;
export const targetText = (mode: F1TestMode, { setsMin, setsMax, valueMin, valueMax }: F1Target) =>
  range(setsMin, setsMax) + " hiệp, mỗi hiệp " + range(valueMin, valueMax) + (mode === "time" ? " giây" : " lần");
export const topText = (mode: F1TestMode, { setsMax, valueMax }: F1Target) =>
  setsMax + " hiệp, mỗi hiệp " + valueMax + (mode === "time" ? " giây" : " lần");
