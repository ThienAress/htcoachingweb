import {
  assessmentQuery, progressQuery, weeklyCorrectionRequest, weeklyHistoryQuery, weeklyParams,
  weeklySaveRequest, weeklySubmitRequest,
} from "@htcoaching/contracts";
import {
  correctWeek, readAssessments, readPeriods, readProgress, readWeek, readWeekHistory, saveWeek, submitWeek,
} from "../../controllers/v1/progress.v1.controller.js";
import { progressReadLimiter, weeklyCheckinMutationLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const weeklyInput = schemas => platformInput({
  params: weeklyParams, ...schemas,
  paramsError: { success: false, code: "VALIDATION_FAILED", message: "Kỳ báo cáo chưa hợp lệ. Vui lòng chọn lại." },
});

export const registerProgressRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/weekly-checkins/me", auth: "bearer",
    operation: "weekly_checkin.periods", validate: platformInput(), handler: readPeriods,
  });
  defineRoute(router, {
    method: "get", path: "/weekly-checkins/:weekStartDateKey", auth: "bearer",
    operation: "weekly_checkin.read", validate: weeklyInput(), handler: readWeek,
  });
  defineRoute(router, {
    method: "put", path: "/weekly-checkins/:weekStartDateKey", auth: "bearer",
    operation: "weekly_checkin.save", userLimiter: weeklyCheckinMutationLimiter,
    validate: weeklyInput({ body: weeklySaveRequest }), handler: saveWeek,
  });
  defineRoute(router, {
    method: "post", path: "/weekly-checkins/:weekStartDateKey/submit", auth: "bearer",
    operation: "weekly_checkin.submit", userLimiter: weeklyCheckinMutationLimiter,
    validate: weeklyInput({ body: weeklySubmitRequest }), handler: submitWeek,
  });
  defineRoute(router, {
    method: "post", path: "/weekly-checkins/:weekStartDateKey/corrections", auth: "bearer",
    operation: "weekly_checkin.correct", userLimiter: weeklyCheckinMutationLimiter,
    validate: weeklyInput({ body: weeklyCorrectionRequest }), handler: correctWeek,
  });
  defineRoute(router, {
    method: "get", path: "/weekly-checkins/:weekStartDateKey/revisions", auth: "bearer",
    operation: "weekly_checkin.revisions", validate: weeklyInput({ query: weeklyHistoryQuery }), handler: readWeekHistory,
  });
  defineRoute(router, {
    method: "get", path: "/progress", auth: "bearer",
    operation: "progress.read", userLimiter: progressReadLimiter,
    validate: platformInput({ query: progressQuery }), handler: readProgress,
  });
  defineRoute(router, {
    method: "get", path: "/body-assessments", auth: "bearer",
    operation: "body_assessment.list", validate: platformInput({ query: assessmentQuery }), handler: readAssessments,
  });
};
