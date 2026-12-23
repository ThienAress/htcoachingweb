import {
  coachAssessmentClientParams, coachAssessmentParams, coachAssessmentPublishRequest, coachAssessmentQuery,
  coachAssessmentSaveRequest,
} from "@htcoaching/contracts";
import { publish, read, save } from "../../controllers/v1/coachBodyAssessments.v1.controller.js";
import {
  v1IpLimiter, v1ReadLimiter, v1WriteLimiter, weeklyCheckinMutationLimiter,
} from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

const write = {
  auth: "bearer", limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, weeklyCheckinMutationLimiter],
};

export function registerCoachAssessmentRoutes(router) {
  defineRoute(router, {
    method: "get", path: "/coach-body-assessments/:clientId", auth: "bearer",
    operation: "coach_assessment.read", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachAssessmentClientParams, query: coachAssessmentQuery }), handler: read,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/coach-body-assessments/:clientId/:weekStartDateKey", operation: "coach_assessment.save",
    validate: coachInput({ params: coachAssessmentParams, body: coachAssessmentSaveRequest }), handler: save,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/coach-body-assessments/:clientId/:weekStartDateKey/publish",
    operation: "coach_assessment.publish",
    validate: coachInput({ params: coachAssessmentParams, body: coachAssessmentPublishRequest }), handler: publish,
  });
}
