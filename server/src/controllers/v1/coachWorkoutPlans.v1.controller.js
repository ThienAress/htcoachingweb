import { coachPlanRemovedResponse, coachPlanResponse, coachPlansResponse } from "@htcoaching/contracts";
import {
  assessCoachPlan, copyCoachPlan, createCoachPlan, editCoachPlan, listCoachPlans, ownPlan, readCoachPlan, removeCoachPlan,
} from "../../services/coachWorkoutPlan.service.js";
import { coachThread } from "./coachThread.js";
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

export const { comments: planComments, addComment: addPlanComment } =
  coachThread("workout_plan", req => ownPlan(req.coach, req.params.id));
