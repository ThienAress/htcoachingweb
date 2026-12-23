import {
  coachPlanRemovedResponse, coachPlanResponse, coachPlansResponse, commentResponse, commentThreadResponse,
} from "@htcoaching/contracts";
import AuditLog from "../../models/AuditLog.js";
import {
  assessCoachPlan, copyCoachPlan, createCoachPlan, editCoachPlan, listCoachPlans, ownPlan, readCoachPlan, removeCoachPlan,
} from "../../services/coachWorkoutPlan.service.js";
import { createCoachingComment } from "../../services/coachingComment.service.js";
import { listCoachingComments } from "../../services/coachingCommentRead.service.js";
import { commentView } from "./comments.v1.controller.js";
import { respond } from "./respond.js";

const adding = add => respond(coachPlanResponse, async (req, res) => {
  const { plan, replay } = await add(req);
  if (!replay) res.status(201);
  return plan;
});

export const listPlans = respond(coachPlansResponse, req => listCoachPlans(req.coach, req.query));
export const readPlan = respond(coachPlanResponse, req => readCoachPlan(req.coach, req.params.id));
export const createPlan = adding(req => createCoachPlan(req.coach, req.body));
export const copyPlan = adding(req => copyCoachPlan(req.coach, req.params.id, req.body));
export const editPlan = respond(coachPlanResponse, req => editCoachPlan(req.coach, req.params.id, req.body));
export const assessPlan = respond(coachPlanResponse, req => assessCoachPlan(req.coach, req.params.id, req.body));
export const removePlan = respond(coachPlanRemovedResponse, req => removeCoachPlan(req.coach, req.params.id));

async function commentTarget(req) {
  const plan = await ownPlan(req.coach, req.params.id);
  return { actor: req.coach, targetType: "workout_plan", targetId: String(plan._id) };
}

const audit = (actor, action, clientId) => AuditLog.create({
  actorId: actor.id, actorRole: actor.role, action,
  targetType: "user", targetId: clientId, metadata: { targetType: "workout_plan" },
});

export const planComments = respond(commentThreadResponse, async req => {
  const { items, capabilities, pagination, auditClientId } = await listCoachingComments({
    ...await commentTarget(req), page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 20),
  });
  await audit(req.coach, "read_coaching_comment_thread", auditClientId);
  return { items: items.map(commentView), canComment: capabilities.canComment, pagination };
});

export const addPlanComment = respond(commentResponse, async (req, res) => {
  const { requestId, body } = req.body;
  const result = await createCoachingComment({ ...await commentTarget(req), requestId: requestId.toLowerCase(), body });
  await audit(req.coach, "write_coaching_comment", result.auditClientId);
  if (!result.idempotentReplay) res.status(201);
  return commentView(result.data);
});
