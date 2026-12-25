import { expect, it } from "vitest";
import { f1AssessmentRequest, f1Metrics, gradeF1Metric, gradeF1Overall, scoreF1Result, scoreF1Volume } from "../src/index.js";

const test = { name: "Wall Push-Up", tier: "easy", notes: "", mode: "reps", sets: 3, value: 10, target: null };
const result = { name: "Treadmill Walk", tier: null, notes: "", result: 24.5 };
const view = { normal: true, signs: [] };
const form = {
  revision: null, notes: "Lệch nhẹ",
  posture: { feetAnkles: "normal", knees: "normal", lphc: "normal", shouldersThoracic: "normal", headNeck: "normal" },
  overheadSquat: { anterior: view, lateral: view, posterior: { normal: false, signs: ["heel_rise"] } },
  metrics: Object.fromEntries(f1Metrics.map(metric => [metric, metric === "cardioCapacity" || metric === "recoveryHeartRate" ? [result] : [test]])),
};
const accepts = (body: unknown) => f1AssessmentRequest.safeParse(body).success;
const push = (...upperBodyPush: unknown[]) => ({ ...form, metrics: { ...form.metrics, upperBodyPush } });

it("nhận phiếu đủ mục, kể cả bài chưa có kết quả", () => {
  expect(accepts(form)).toBe(true);
  expect(accepts(push({ ...test, mode: null, sets: null, value: null }))).toBe(true);
  expect(accepts(push())).toBe(true);
});

it("không nhận điểm tự khai, trường lạ, bài trùng tên, quá ba bài và số ngoài khoảng", () => {
  const named = (name: string) => ({ ...test, name });
  for (const body of [
    { ...form, overallPhysicalLevel: "good" }, { ...form, notes: " " }, { ...form, posture: { ...form.posture, knees: null } },
    { ...form, overheadSquat: { ...form.overheadSquat, anterior: { normal: true, signs: ["feet_turn_out"] } } },
    push({ ...test, score: 10 }), push({ ...test, sets: 21 }), push({ ...test, value: 0 }), push(result), push(test, named(" wall push-up ")),
    push(test, named("A"), named("B"), named("C")), push({ ...test, target: { setsMin: 3, setsMax: 2, valueMin: 8, valueMax: 10 } }),
  ]) expect(accepts(body), JSON.stringify(body).slice(0, 160)).toBe(false);
});

it("chấm điểm theo khối lượng và độ khó, thiếu số thì chưa có điểm", () => {
  expect(scoreF1Volume({ mode: "reps", sets: 3, value: 10 })).toBe(10);
  expect(scoreF1Volume({ mode: "reps", sets: 3, value: null })).toBeNull();
  expect(scoreF1Result("recoveryHeartRate", 25)).toBe(10);
  expect(gradeF1Metric([{ tier: "easy", score: 10 }])).toEqual({ score: 7, level: "average" });
  expect(gradeF1Metric([{ tier: null, score: 10 }, { tier: "easy", score: null }])).toEqual({ score: 10, level: "good" });
  expect(gradeF1Metric([])).toEqual({ score: null, level: null });
  expect(gradeF1Overall({ scores: [null], posture: {}, overheadSquat: {}, restingHeartRate: 60 })).toBeNull();
  expect(gradeF1Overall({ scores: [10, 2], posture: {}, overheadSquat: {}, restingHeartRate: null })).toBe("average");
});
