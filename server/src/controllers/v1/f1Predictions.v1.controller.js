import { f1PredictionResponse } from "@htcoaching/contracts";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import { createF1Prediction, readF1Prediction } from "../../services/f1Prediction.service.js";
import { translateTrainingFocus } from "../../services/f1ReportEngine.service.js";
import { labels, text, texts } from "./f1Reports.v1.controller.js";
import { respond } from "./respond.js";

const keys = ["weightKg", "bodyFatPercent", "bmi", "waistCm", "hipCm", "restingHeartRate"];
const methods = { full_body: "Full Body Workout", upper_lower: "Upper / Lower", push_pull: "Push / Pull", push_pull_legs: "Push Pull Legs (PPL)" };
const number = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);

function scheduleDto(schedule) {
  if (schedule?.days?.length !== 7) return null;
  const days = schedule.days.map(Boolean);
  return {
    sessions: days.filter(Boolean).length, minutes: number(schedule.sessionMinutes), days, note: text(schedule.note),
    method: schedule.split === "custom" ? text(schedule.customSplitName) || "Tự đặt" : methods[schedule.split] ?? "",
  };
}

export function stageDto(stage, index, { designed, baseline, checkpoint }) {
  const { projected, projectedRange, deltaFromBaseline, summary } = checkpoint ?? {};
  const focus = translateTrainingFocus(stage.keyFocus);
  return {
    order: stage.stageOrder || index + 1, phase: stage.phaseKey, weeks: number(stage.durationWeeks) ?? 0,
    objective: text(stage.objective), reason: text(stage.entryReason),
    // Trọng tâm HLV tự gõ thì giữ nguyên, trọng tâm của hệ thống thì bỏ mã chưa có tên tiếng Việt.
    focus: designed ? texts(focus) : labels(focus), changes: texts(stage.expectedChanges), exit: texts(stage.exitCriteria),
    schedule: scheduleDto(stage.weeklySchedule), level: projected?.overallPhysicalLevel || null, summary: text(summary),
    metrics: keys.flatMap(key => {
      const expected = number(projected?.[key]);
      if (expected === null) return [];
      const { min, max } = projectedRange?.[key] ?? {};
      const range = number(min) === null || number(max) === null ? null : { min: number(min), max: number(max) };
      return [{ key, now: number(baseline?.[key]), expected, change: number(deltaFromBaseline?.[key]), range }];
    }),
  };
}

async function state(customer) {
  const { prediction, blocker, reportOutdated, outdated, locked, laterStages } = await readF1Prediction(customer);
  if (!prediction) return { blocker, reportOutdated, prediction: null };
  const { sourceSummary: source, outcomeTable: outcome, phaseRoadmap } = prediction;
  const goal = outcome?.goalProgress;
  const designed = prediction.planSource === "trainer";
  return {
    blocker, reportOutdated, prediction: {
      id: String(prediction._id), createdAt: prediction.createdAt.toISOString(), outdated, designed, locked, laterStages,
      goal: source?.primaryGoal || null, weightKg: number(source?.currentWeightKg), bodyFatPercent: number(source?.bodyFatPercent),
      level: source?.overallPhysicalLevel || null,
      stages: (phaseRoadmap ?? []).filter(stage => stage.phaseKey).map((stage, index) => stageDto(stage, index, {
        designed, baseline: outcome?.baseline, checkpoint: outcome?.phaseCheckpoints?.[index],
      })),
      target: goal?.summary ? {
        weightKg: number(goal.targetWeightKg), timeframe: text(goal.timeframeText), percent: number(goal.achievedPercent),
        onTime: goal.fitsTimeframe ?? null, summary: text(goal.summary),
      } : null,
    },
  };
}

export const readPrediction = respond(f1PredictionResponse, async req => state(await ownedF1Customer(req.params.id, req.coach.id)));

export const createPrediction = respond(f1PredictionResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  await createF1Prediction({ customer, actor: req.coach, context: auditContext(req), ...req.body });
  return state(customer);
});
