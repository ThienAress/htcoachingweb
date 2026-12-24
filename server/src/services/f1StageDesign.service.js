import { isDeepStrictEqual } from "node:util";
import { buildDesignedNext, buildDesignedStage } from "../controllers/f1Customer/phaseReview.design.js";
import { PLAN_MODES, describePlanMode, planModeError, planModeForStage } from "../controllers/f1Customer/planMode.helpers.js";
import { buildPhaseRoadmap } from "../controllers/f1Customer/resultPrediction.helpers.js";
import { buildTrainerStageOne, normalizeCustomStage } from "../controllers/f1Customer/stageDesign.helpers.js";
import {
  MAX_F1_STAGES, openPhaseChain, phaseIntake, phaseReviewChanged, readPhaseChain, replacePhaseReview,
} from "./f1PhaseReview.service.js";
import {
  assertF1Predictable, f1PredictionLocked, readF1Prediction, startPhase, storeF1Prediction,
} from "./f1Prediction.service.js";

const PHASES = ["phase_1", "phase_2", "phase_3", "phase_4", "phase_5"];
// Số buổi mỗi tuần trong hồ sơ của khách được rải đều, thứ Hai là ngày đầu tuần. Cùng cách rải với web.
const SPREAD_DAYS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const spreadDays = count => {
  const picked = SPREAD_DAYS[Math.round(Number(count))] ?? SPREAD_DAYS[3];
  return Array.from({ length: 7 }, (_, index) => picked.includes(index));
};
const defaultMinutes = value => {
  const minutes = Math.round(Number(value));
  return minutes >= 15 && minutes <= 240 ? minutes : 60;
};
const defaultWeeks = value => Math.min(24, Math.max(4, Math.round(Number(value) || 8)));
const known = phase => PHASES.includes(phase) ? phase : null;
const sourcesReady = chain => Boolean(chain.intake && chain.assessment && chain.aiReport);

/** Bản để điền vào phiếu thiết kế: lấy kế hoạch đã có, phần chưa có lịch tập thì theo hồ sơ của khách. */
function draftOf({ plan, overrides, training, phase }) {
  const schedule = plan?.weeklySchedule ?? {};
  return {
    phase: known(plan?.phaseKey) ?? phase ?? "phase_1", weeks: defaultWeeks(plan?.durationWeeks),
    objective: plan?.objective ?? "", reason: plan?.entryReason ?? "",
    focus: plan?.keyFocus ?? [], changes: plan?.expectedChanges ?? [], exit: plan?.exitCriteria ?? [],
    days: schedule.days?.length === 7 ? schedule.days.map(Boolean) : spreadDays(training?.trainingDaysPerWeek),
    minutes: schedule.sessionMinutes || defaultMinutes(training?.sessionDurationMinutes),
    split: schedule.split || "full_body", method: schedule.customSplitName ?? "", note: schedule.note ?? "", overrides: overrides ?? {},
  };
}

function openStage({ prediction, chain, mode, sources }) {
  const { blocker, intake, assessment, report } = sources;
  if (!prediction) {
    if (blocker) return null;
    const suggested = known(startPhase(report));
    const phase = suggested ?? "phase_1";
    const [plan] = buildPhaseRoadmap({ personalizedPath: [phase], intake, assessment, aiReport: report });
    return { order: 1, revision: null, saved: false, suggested, systemWeeks: null, design: draftOf({ plan, training: intake.trainingProfileGoal, phase }) };
  }
  const { reviews } = chain;
  const latest = reviews.at(-1);
  if (!latest) {
    // Đã có đánh giá thì tạo lại giai đoạn 1 sẽ bỏ các đánh giá đó, nên chỉ sửa được khi chưa đánh giá lần nào.
    if (mode.initial !== "trainer" || mode.locked || blocker) return null;
    return {
      order: 1, revision: String(prediction._id), saved: true, suggested: known(startPhase(report)), systemWeeks: null,
      design: draftOf({ plan: prediction.phaseRoadmap?.[0], overrides: prediction.outcomeTable?.phaseCheckpoints?.[0]?.overrides, training: intake.trainingProfileGoal }),
    };
  }
  const order = latest.stageOrder + 1;
  if (!sourcesReady(chain) || !latest.profileConfirmedAt || order > MAX_F1_STAGES || planModeForStage(mode, order) !== "trainer") return null;
  const saved = latest.nextPlanSource === "trainer";
  const weeks = Number(latest.nextPhasePlan?.durationWeeks);
  return {
    order, revision: latest.updatedAt.toISOString(), saved, suggested: known(latest.evaluation?.nextPhaseKey),
    systemWeeks: !saved && weeks > 0 && weeks < 4 ? weeks : null,
    design: draftOf({
      plan: latest.nextPhasePlan, overrides: latest.nextOutcome?.checkpoint?.overrides,
      training: phaseIntake(chain, latest.stageOrder, latest.profile)?.trainingProfileGoal,
    }),
  };
}

const adjustedIn = (order, checkpoint) => Object.keys(checkpoint?.overrides ?? {})
  .map(key => ({ order, key, system: checkpoint.systemProjected?.[key] ?? null }));

/** Cách dựng của khách và giai đoạn HLV được thiết kế lúc này. */
export async function readF1StageDesign(customer) {
  const [sources, chain] = await Promise.all([readF1Prediction(customer), readPhaseChain(customer)]);
  const { prediction } = sources;
  const mode = prediction ? describePlanMode({ customer, prediction }) : null;
  const reviews = chain.reviews ?? [];
  const settled = reviews.every(review => review.profileConfirmedAt);
  return {
    customer, blocker: prediction && reviews.length && !sourcesReady(chain) ? "sources" : sources.blocker,
    mode: mode && { current: mode.current, locked: mode.locked, switchFrom: mode.locked || !settled ? null : reviews.length + 2 },
    open: openStage({ prediction, chain, mode, sources }),
    adjusted: [
      ...adjustedIn(1, prediction?.outcomeTable?.phaseCheckpoints?.[0]),
      ...reviews.flatMap(review => adjustedIn(review.stageOrder + 1, review.nextOutcome?.checkpoint)),
    ],
  };
}

/** Phần hệ thống tính cho giai đoạn, số tuần và số buổi HLV đang chọn, cùng cách tính với bản xem trước trên web. */
export async function suggestF1Stage({ customer, stage, phase, weeks, sessions }) {
  const custom = normalizeCustomStage({
    phaseKey: phase, durationWeeks: weeks, weeklySchedule: { days: spreadDays(sessions), sessionMinutes: 60, split: "full_body" },
  });
  const systemOf = sources => buildPhaseRoadmap({ personalizedPath: [phase], ...sources })[0];
  if (stage === 1) {
    const { intake, assessment, report: aiReport, blocker } = await readF1Prediction(customer);
    assertF1Predictable(blocker);
    const system = systemOf({ intake, assessment, aiReport });
    const { outcomeTable } = buildTrainerStageOne({ intake, assessment, aiReport, custom });
    return { ...system, baseline: outcomeTable.baseline, projected: outcomeTable.phaseCheckpoints[0].systemProjected };
  }
  const chain = await openPhaseChain(customer);
  const review = chain.reviews.find(item => item.stageOrder === stage - 1);
  if (!review || stage - 1 < chain.reviews.length) throw phaseReviewChanged();
  const { built: { nextPhasePlan, nextOutcome }, intake } = buildDesignedNext({ chain, review, stageOrder: stage - 1, custom });
  return {
    ...systemOf({ intake, assessment: chain.assessment, aiReport: chain.aiReport }),
    entryReason: nextPhasePlan.entryReason, keyFocus: nextPhasePlan.keyFocus, baseline: nextOutcome.baseline, projected: nextOutcome.checkpoint.projected,
  };
}

const wrongMode = () => planModeError("This stage follows the other plan mode", "F1_PLAN_MODE_MISMATCH");

async function saveFirst({ customer, actor, context, requestId, revision, custom }) {
  const [{ prediction, blocker, ...sources }, chain] = await Promise.all([readF1Prediction(customer), readPhaseChain(customer)]);
  // Bấm lưu lại sau khi mất phản hồi thì bản này đã được tạo.
  if (prediction?.requestId === requestId) return;
  assertF1Predictable(blocker);
  if (prediction) {
    const mode = describePlanMode({ customer, prediction });
    if (mode.locked) throw planModeError("F1 plan mode was switched", "F1_PLAN_MODE_LOCKED");
    if (mode.initial !== "trainer") throw wrongMode();
    if (chain.reviews?.length) throw f1PredictionLocked();
  }
  if ((prediction ? String(prediction._id) : null) !== revision) throw phaseReviewChanged();
  await storeF1Prediction({ customer, sources, actor, context, requestId, regenerate: true, custom });
}

const designedParts = ({ nextPhasePlan: plan, nextOutcome }) => [
  plan.phaseKey, plan.durationWeeks, plan.objective, plan.entryReason, plan.keyFocus, plan.expectedChanges, plan.exitCriteria,
  plan.weeklySchedule, nextOutcome.checkpoint?.overrides ?? {},
];

async function saveNext({ customer, actor, stage, revision, custom }) {
  const chain = await openPhaseChain(customer);
  const review = chain.reviews.find(item => item.stageOrder === stage - 1);
  if (!review || stage - 1 < chain.reviews.length || !review.profileConfirmedAt) throw phaseReviewChanged();
  if (planModeForStage(describePlanMode({ customer, prediction: chain.prediction }), stage) !== "trainer") throw wrongMode();
  const designed = buildDesignedStage({ chain, review, stageOrder: stage - 1, custom, designedBy: actor.id });
  if (review.updatedAt.toISOString() !== revision) {
    if (review.nextPlanSource === "trainer" && isDeepStrictEqual(designedParts(review), designedParts(designed))) return;
    throw phaseReviewChanged();
  }
  await replacePhaseReview(review, { ...designed, nextPlanSource: "trainer" });
}

export function saveF1StageDesign({ design, ...input }) {
  const { phase, weeks, objective, reason, focus, changes, exit, days, minutes, split, method, note, overrides } = design;
  const custom = normalizeCustomStage({
    phaseKey: phase, durationWeeks: weeks, objective, entryReason: reason, keyFocus: focus, expectedChanges: changes, exitCriteria: exit,
    weeklySchedule: { days, sessionMinutes: minutes, split, customSplitName: method, note }, overrides,
  });
  return input.stage === 1 ? saveFirst({ ...input, custom }) : saveNext({ ...input, custom });
}

/** Đã đổi đúng sang cách này rồi thì coi như xong, để bấm lại sau khi mất phản hồi không báo lỗi. */
export const alreadyInF1Mode = ({ planModeLockedAt, planModeSwitchTo }, target) =>
  Boolean(planModeLockedAt) && PLAN_MODES.includes(target) && planModeSwitchTo === target;
