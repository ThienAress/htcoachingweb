import {
  coachGoalParams, coachHabitArchiveRequest, coachHabitEditRequest, coachHabitQuery, coachHabitRequest,
  coachTargetRequest, habitParams,
} from "@htcoaching/contracts";
import {
  addHabit, changeHabit, changeTarget, habits, removeHabit, target,
} from "../../controllers/v1/coachGoals.v1.controller.js";
import {
  coachingHabitMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter, wellnessTargetMutationLimiter,
} from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

const read = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const write = { auth: "bearer", limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, coachingHabitMutationLimiter] };

export function registerCoachGoalRoutes(router) {
  defineRoute(router, {
    ...read, method: "get", path: "/coach-wellness-targets/:clientId", operation: "coach_target.read",
    validate: coachInput({ params: coachGoalParams }), handler: target,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/coach-wellness-targets/:clientId", operation: "coach_target.save",
    userLimiter: [v1WriteLimiter, wellnessTargetMutationLimiter],
    validate: coachInput({ params: coachGoalParams, body: coachTargetRequest }), handler: changeTarget,
  });
  defineRoute(router, {
    ...read, method: "get", path: "/coach-habits", operation: "coach_habit.list",
    validate: coachInput({ query: coachHabitQuery }), handler: habits,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-habits", operation: "coach_habit.create",
    validate: coachInput({ body: coachHabitRequest }), handler: addHabit,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/coach-habits/:id", operation: "coach_habit.update",
    validate: coachInput({ params: habitParams, body: coachHabitEditRequest }), handler: changeHabit,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-habits/:id/archive", operation: "coach_habit.archive",
    validate: coachInput({ params: habitParams, body: coachHabitArchiveRequest }), handler: removeHabit,
  });
}
