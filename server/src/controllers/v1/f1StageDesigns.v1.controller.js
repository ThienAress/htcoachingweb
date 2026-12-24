import { f1OverrideRanges, f1StageDesignResponse, f1StageSuggestionResponse } from "@htcoaching/contracts";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import { switchF1PlanMode } from "../../services/f1PlanMode.service.js";
import { translateTrainingFocus } from "../../services/f1ReportEngine.service.js";
import { alreadyInF1Mode, readF1StageDesign, saveF1StageDesign, suggestF1Stage } from "../../services/f1StageDesign.service.js";
import { labels, text, texts } from "./f1Reports.v1.controller.js";
import { respond } from "./respond.js";

const metrics = Object.keys(f1OverrideRanges);
const number = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
/** Tối đa 6 dòng như phiếu thiết kế. Trọng tâm của hệ thống thì bỏ mã chưa có tên tiếng Việt, HLV tự gõ thì giữ nguyên. */
const focusOf = (items, typed) => (typed ? texts : labels)(translateTrainingFocus(items ?? [])).slice(0, 6);

function designDto({ design, saved }) {
  return {
    ...design, objective: text(design.objective), reason: text(design.reason), focus: focusOf(design.focus, saved),
    changes: texts(design.changes).slice(0, 6), exit: texts(design.exit).slice(0, 6),
    overrides: Object.fromEntries(metrics.map(key => [key, number(design.overrides[key])])),
  };
}

async function state(id, trainerId) {
  const { customer: { fullName, code }, blocker, mode, open, adjusted } = await readF1StageDesign(await ownedF1Customer(id, trainerId));
  return {
    customer: { name: fullName, code }, blocker, mode, open: open && { ...open, design: designDto(open) },
    adjusted: adjusted.map(({ order, key, system }) => ({ order, key, system: number(system) })),
  };
}

export const readStageDesign = respond(f1StageDesignResponse, req => state(req.params.id, req.coach.id));

export const readStageSuggestion = respond(f1StageSuggestionResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  const { stage, phase, weeks, sessions } = req.query;
  const system = await suggestF1Stage({ customer, phase, stage: Number(stage), weeks: Number(weeks), sessions: Number(sessions) });
  return {
    phase, weeks: number(system.durationWeeks) ?? 0, objective: text(system.objective), reason: text(system.entryReason),
    focus: focusOf(system.keyFocus), changes: texts(system.expectedChanges).slice(0, 6), exit: texts(system.exitCriteria).slice(0, 6),
    metrics: metrics.map(key => ({ key, now: number(system.baseline?.[key]), expected: number(system.projected?.[key]) })),
  };
});

export const saveStageDesign = respond(f1StageDesignResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  await saveF1StageDesign({ customer, actor: req.coach, context: auditContext(req), ...req.body });
  return state(req.params.id, req.coach.id);
});

export const savePlanMode = respond(f1StageDesignResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  const { mode } = req.body;
  if (!alreadyInF1Mode(customer, mode)) await switchF1PlanMode({ customer, target: mode, actor: req.coach, context: auditContext(req) });
  return state(req.params.id, req.coach.id);
});
