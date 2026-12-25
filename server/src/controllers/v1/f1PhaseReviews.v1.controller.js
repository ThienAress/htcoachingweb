import { f1PhaseReviewsResponse } from "@htcoaching/contracts";
import { getVietnamDateKey } from "../../utils/dateKey.js";
import { f1TargetOf } from "../../services/f1Assessment.service.js";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import {
  MAX_F1_STAGES, deleteF1PhaseReview, phaseChecks, phaseContext, readPhaseChain, retestKind, saveF1PhaseReview, saveF1StageGoals, stageProfile,
} from "../../services/f1PhaseReview.service.js";
import { describePlanMode, planModeForStage } from "../f1Customer/planMode.helpers.js";
import { surveySections } from "./f1Customers.v1.controller.js";
import { stageDto } from "./f1Predictions.v1.controller.js";
import { text, texts } from "./f1Reports.v1.controller.js";
import { respond } from "./respond.js";

const measures = ["weightKg", "waistCm", "hipCm", "bodyFatPercent", "restingHeartRate"];
const number = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, number(source?.[key])]));
const retestValues = ({ sets, reps, durationSec, result, level }) =>
  ({ sets: number(sets), value: number(result) ?? number(durationSec) ?? number(reps), level: level || null });

function formDto(chain, order, review) {
  const context = phaseContext(chain, order, review?.profile);
  if (!context) return null;
  const statuses = new Map(review?.recommendationChecks.map(({ text: name, status }) => [name, status]));
  const retests = new Map(review?.retests.map(item => [item.metricKey + "|" + item.name, item]));
  const squat = review?.ohsa.items ?? [];
  const resolved = new Set(squat.filter(({ status }) => status === "resolved").map(({ view, key, label }) => view + "|" + (key || label)));
  return {
    order, phase: context.phaseKey, weeks: number(context.durationWeeks) ?? 0, revision: review?.updatedAt.toISOString() ?? null,
    heightCm: context.heightCm, planned: context.plannedSessions, start: pick(context.start, measures),
    checks: phaseChecks(context).map(name => ({ text: name, status: statuses.get(name) ?? null })),
    retests: context.retests.map(item => {
      const saved = retests.get(item.metricKey + "|" + item.name);
      const kind = retestKind(item);
      return {
        metric: item.metricKey, name: item.name, tier: item.tier || null, kind,
        target: kind === "reps" || kind === "time" ? f1TargetOf(item.selectedProtocol) : null,
        before: retestValues({ ...item.previous, level: item.previousLevel }), saved: saved ? retestValues(saved) : null,
      };
    }),
    squat: [
      ...context.ohsaItems.map(({ view, key, label }) => ({ view, key, label, status: resolved.has(view + "|" + key) ? "resolved" : "persists" })),
      ...squat.filter(({ status }) => status === "new").map(({ view, label }) => ({ view, key: "", label, status: "new" })),
    ],
    saved: review ? {
      measuredOn: getVietnamDateKey(review.measuredAt), actual: pick(review.actual, measures),
      adherence: {
        planned: review.adherence.plannedSessions, completed: review.adherence.completedSessions,
        nutrition: review.adherence.nutrition, sleep: review.adherence.sleep,
      },
      safety: {
        newPain: !!review.safety?.newPain, newInjury: !!review.safety?.newInjury, warningSigns: !!review.safety?.warningSigns,
        note: review.safety?.note ?? "",
      },
    } : null,
  };
}

export function reviewDto({ stageOrder, phaseKey, measuredAt, actual, evaluation: result, nextPhasePlan, nextOutcome, nextPlanSource, profileConfirmedAt }) {
  const designed = nextPlanSource === "trainer";
  return {
    order: stageOrder, phase: phaseKey, weeks: number(result.stageWeeks) ?? 0, measuredOn: getVietnamDateKey(measuredAt), score: result.total,
    decision: result.decision, warnings: texts(result.warnings), safetyNote: text(result.safetyNote),
    parts: ["sessions", "advice", "retest", "ohsa", "body"].map(key =>
      ({ key, points: number(result.breakdown?.[key]?.points), max: number(result.breakdown?.[key]?.max) })),
    gaps: (result.gaps ?? []).filter(item => !/^[a-z0-9_]+$/i.test(item.text)).map(item => ({ text: text(item.text), points: item.points })),
    to80: number(result.pointsTo80) ?? 0, to90: number(result.pointsTo90) ?? 0,
    measures: ["weightKg", "bodyFatPercent", "bmi", "waistCm", "hipCm", "restingHeartRate"].flatMap(key => {
      const row = { key, start: number(result.start?.[key]), expected: number(result.projected?.[key]), actual: number(actual[key]) };
      return row.actual === null ? [] : [row];
    }),
    next: profileConfirmedAt && nextPhasePlan?.phaseKey ? {
      designed, carry: texts(nextPhasePlan.carryOver).filter(item => !/^[a-z0-9_]+$/i.test(item)),
      stage: {
        ...stageDto(nextPhasePlan, stageOrder, { designed, baseline: nextOutcome?.baseline, checkpoint: nextOutcome?.checkpoint }),
        summary: text(nextOutcome?.projectionNote),
      },
    } : null,
  };
}

function goalsDto(chain, review) {
  const { healthScreening, lifestyleNutrition, trainingProfileGoal } = surveySections(stageProfile(chain, review));
  const { currentlyTraining, trainingDaysPerWeek, sessionDurationMinutes, primaryGoal, targetWeightKg, targetTimeframe } = trainingProfileGoal;
  return {
    order: review.stageOrder + 1, revision: review.updatedAt.toISOString(), confirmed: !!review.profileConfirmedAt,
    healthScreening, lifestyleNutrition,
    trainingProfileGoal: { currentlyTraining, trainingDaysPerWeek, sessionDurationMinutes, primaryGoal, targetWeightKg, targetTimeframe },
  };
}

async function state(customer) {
  const chain = await readPhaseChain(customer);
  const { prediction, intake, assessment, aiReport, reviews = [] } = chain;
  const blocker = !prediction ? "prediction" : !intake || !assessment || !aiReport ? "sources" : null;
  const latest = reviews.at(-1);
  const order = reviews.length + 1;
  const editable = !blocker && latest && latest.nextPlanSource !== "trainer";
  return {
    blocker, reviews: reviews.map(reviewDto),
    designOnWeb: !!prediction && planModeForStage(describePlanMode({ customer, prediction }), order) === "trainer" && !!latest && latest.nextPlanSource !== "trainer",
    edit: editable ? formDto(chain, latest.stageOrder, latest) : null,
    next: blocker || order > MAX_F1_STAGES || (latest && !latest.profileConfirmedAt) ? null : formDto(chain, order),
    goals: editable ? goalsDto(chain, latest) : null,
  };
}

const change = save => respond(f1PhaseReviewsResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  await save({ customer, actorId: req.coach.id, stage: Number(req.params.stage), input: req.body });
  return state(customer);
});

export const readPhaseReviews = respond(f1PhaseReviewsResponse, async req => state(await ownedF1Customer(req.params.id, req.coach.id)));
export const savePhaseReview = change(saveF1PhaseReview);
export const saveStageGoals = change(saveF1StageGoals);
export const deletePhaseReview = respond(f1PhaseReviewsResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  await deleteF1PhaseReview({ customer, actor: req.coach, context: auditContext(req), stage: Number(req.params.stage) });
  return state(customer);
});
