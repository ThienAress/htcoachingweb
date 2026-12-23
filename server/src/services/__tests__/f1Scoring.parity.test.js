import { expect, it } from "vitest";
import { f1TierWeights, gradeF1Metric, gradeF1Overall, scoreF1Result, scoreF1Volume } from "@htcoaching/contracts";
import { computeCardioCapacityScore, computeRecoveryScore, scoreAgainstProtocol } from "../../../../client/src/utils/assessment.helpers.js";
import { DEFAULT_PROTOCOLS, TIER_WEIGHTS, aggregateExercises } from "../../../../client/src/utils/assessmentExercises.js";
import { computeOverallPhysicalLevel } from "../f1AssessmentLevel.service.js";

const web = score => score === "" ? null : Number(score);

it("app và máy chủ chấm từng bài giống web, kể cả khi HLV đổi khối lượng", () => {
  const targets = {
    reps: [undefined, { setsMin: 1, setsMax: 4, valueMin: 12, valueMax: 15 }, { setsMin: 3, setsMax: 3, valueMin: 10, valueMax: 10 }],
    time: [undefined, { setsMin: 2, setsMax: 2, valueMin: 30, valueMax: 60 }],
  };
  for (const mode of ["reps", "time"]) for (const target of targets[mode]) for (const sets of [null, 1, 2, 3, 4, 5]) for (const value of [null, 1, 5, 8, 9, 10, 14, 25, 30, 45, 90]) {
    const selectedProtocol = { ...DEFAULT_PROTOCOLS[mode], ...target };
    const expected = scoreAgainstProtocol({ selectedProtocol, sets, reps: mode === "reps" ? value : null, durationSec: mode === "time" ? value : null });
    expect(scoreF1Volume({ mode, sets, value, target }), JSON.stringify({ mode, target, sets, value })).toBe(web(expected));
  }
  for (const result of [null, 1, 8, 12, 15, 20, 24.5, 25, 30, 60]) {
    expect(scoreF1Result("cardioCapacity", result)).toBe(web(computeCardioCapacityScore(result)));
    expect(scoreF1Result("recoveryHeartRate", result)).toBe(web(computeRecoveryScore(result)));
  }
});

it("điểm mỗi mục và mức chung giống web", () => {
  expect(f1TierWeights).toEqual(TIER_WEIGHTS);
  const lists = [[], [["easy", 10]], [["easy", 7.3], ["standard", 8.8]], [["advanced", 9.9], [null, 4.1], ["easy", null]], [["standard", null]]];
  for (const list of lists) {
    const { score, level } = aggregateExercises(list.map(([tier, value]) => ({ tier: tier ?? "", score: value === null ? "" : String(value) })));
    expect(gradeF1Metric(list.map(([tier, value]) => ({ tier, score: value })))).toEqual({ score: web(score), level: level || null });
  }
  const none = { normal: false, signs: [] };
  const postures = [{}, { knees: "normal" }, { knees: "knee_valgus", lphc: "anterior_pelvic_tilt" }];
  const squats = [none, { normal: true, signs: [] }, { normal: false, signs: ["heel_rise", "pes_planus", "pelvic_shift"] }];
  for (const posture of postures) for (const posterior of squats) for (const restingHeartRate of [null, 60, 72, 80, 95]) for (const scores of [[2, 4.4], [6.5, 9.2, 8.1], [10, null]]) {
    const expected = computeOverallPhysicalLevel({
      postureAssessment: posture, movementAssessment: { overheadSquat: { posterior: posterior.signs, posteriorNormal: posterior.normal } },
      strengthAssessment: { upperBodyPush: { score: scores[0] }, upperBodyPull: { score: scores[1] }, lowerBody: { score: scores[2] } },
      cardioAssessment: { restingHeartRate },
    });
    expect(gradeF1Overall({ scores: scores, posture, overheadSquat: { anterior: none, posterior }, restingHeartRate })).toBe(expected);
  }
});
