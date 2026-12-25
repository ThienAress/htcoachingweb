import { practiceEmailRequest } from "@htcoaching/contracts";
import { readPracticeCenter, sendPracticeEmail } from "../../controllers/v1/practiceCenter.v1.controller.js";
import { requirePracticeCenterAccess } from "../../middlewares/practiceCenterAccess.js";
import { practiceCenterLimiter } from "../../middlewares/practiceCenterRateLimit.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

export function registerPracticeCenterRoutes(router) {
  defineRoute(router, {
    method: "get", path: "/practice-center", operation: "practice_center.read", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput(), afterValidate: [requirePracticeCenterAccess], handler: readPracticeCenter,
  });
  defineRoute(router, {
    method: "post", path: "/practice-center/messages", operation: "practice_center.send", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, practiceCenterLimiter],
    validate: coachInput({ body: practiceEmailRequest }), afterValidate: [requirePracticeCenterAccess], handler: sendPracticeEmail,
  });
}
