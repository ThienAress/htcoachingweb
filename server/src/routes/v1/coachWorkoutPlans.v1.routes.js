import {
  coachMealCommentRequest, coachPlanAssessmentRequest, coachPlanCopyRequest, coachPlanEditRequest, coachPlanQuery,
  coachPlanRequest, mealPageQuery, workoutParams,
} from "@htcoaching/contracts";
import {
  addPlanComment, assessPlan, copyPlan, createPlan, editPlan, listPlans, planComments, readPlan, removePlan,
} from "../../controllers/v1/coachWorkoutPlans.v1.controller.js";
import {
  coachingCommentMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
} from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

const read = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const write = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1WriteLimiter };

export function registerCoachPlanRoutes(router) {
  defineRoute(router, {
    ...read, method: "get", path: "/coach-workout-plans", operation: "coach_plan.list",
    validate: coachInput({ query: coachPlanQuery }), handler: listPlans,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-workout-plans", operation: "coach_plan.create",
    validate: coachInput({ body: coachPlanRequest }), handler: createPlan,
  });
  defineRoute(router, {
    ...read, method: "get", path: "/coach-workout-plans/:id", operation: "coach_plan.detail",
    validate: coachInput({ params: workoutParams }), handler: readPlan,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/coach-workout-plans/:id", operation: "coach_plan.update",
    validate: coachInput({ params: workoutParams, body: coachPlanEditRequest }), handler: editPlan,
  });
  defineRoute(router, {
    ...write, method: "delete", path: "/coach-workout-plans/:id", operation: "coach_plan.delete",
    validate: coachInput({ params: workoutParams }), handler: removePlan,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/coach-workout-plans/:id/assessment", operation: "coach_plan.assess",
    validate: coachInput({ params: workoutParams, body: coachPlanAssessmentRequest }), handler: assessPlan,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-workout-plans/:id/duplicate", operation: "coach_plan.duplicate",
    validate: coachInput({ params: workoutParams, body: coachPlanCopyRequest }), handler: copyPlan,
  });
  defineRoute(router, {
    ...read, method: "get", path: "/coach-workout-plans/:id/comments", operation: "coach_plan.comments",
    validate: coachInput({ params: workoutParams, query: mealPageQuery }), handler: planComments,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-workout-plans/:id/comments", operation: "coach_plan.comment",
    userLimiter: [v1WriteLimiter, coachingCommentMutationLimiter],
    validate: coachInput({ params: workoutParams, body: coachMealCommentRequest }), handler: addPlanComment,
  });
}
