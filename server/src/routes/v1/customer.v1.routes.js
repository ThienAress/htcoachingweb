import {
  notificationParams, notificationPreferencesRequest, notificationQuery, todayParams, trainingQuery,
} from "@htcoaching/contracts";
import {
  getPreferences, getPrompt, getToday, getTraining, listNotifications,
  readAllNotifications, readNotification, updatePreferences,
} from "../../controllers/v1/customer.v1.controller.js";
import { apiLimiter, notificationMutationLimiter, todayDashboardReadLimiter } from "../../middlewares/rateLimit.js";
import { requireTodayPlatform } from "../../middlewares/todayPlatform.middleware.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const platformInput = options => {
  const validate = validateV1(options);
  return (req, res, next) => requireTodayPlatform(req, res, () => validate(req, res, next));
};

export const registerCustomerRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/today/prompt-eligibility", auth: "bearer",
    operation: "today_dashboard.prompt_eligibility", limiter: todayDashboardReadLimiter,
    validate: platformInput(), handler: getPrompt,
  });
  defineRoute(router, {
    method: "get", path: "/today/:dateKey", auth: "bearer",
    operation: "today_dashboard.day", limiter: todayDashboardReadLimiter,
    validate: platformInput({
      params: todayParams,
      paramsError: { success: false, code: "INVALID_DATE_KEY", message: "Ngày không hợp lệ. Vui lòng chọn lại ngày." },
    }),
    handler: getToday,
  });
  defineRoute(router, {
    method: "get", path: "/me/training", auth: "bearer",
    operation: "checkin.me", limiter: apiLimiter,
    validate: validateV1({ query: trainingQuery }), handler: getTraining,
  });
  defineRoute(router, {
    method: "get", path: "/notifications", auth: "bearer", operation: "notification.list",
    validate: platformInput({ query: notificationQuery }), handler: listNotifications,
  });
  defineRoute(router, {
    method: "post", path: "/notifications/:notificationId/read", auth: "bearer",
    operation: "notification.read", limiter: notificationMutationLimiter,
    validate: platformInput({
      params: notificationParams,
      paramsError: { success: false, code: "INVALID_NOTIFICATION_ID", message: "Mã thông báo không hợp lệ." },
    }),
    handler: readNotification,
  });
  defineRoute(router, {
    method: "post", path: "/notifications/read-all", auth: "bearer",
    operation: "notification.read_all", limiter: notificationMutationLimiter,
    validate: platformInput(), handler: readAllNotifications,
  });
  defineRoute(router, {
    method: "get", path: "/notifications/preferences", auth: "bearer",
    operation: "notification.preference_read", validate: platformInput(), handler: getPreferences,
  });
  defineRoute(router, {
    method: "put", path: "/notifications/preferences", auth: "bearer",
    operation: "notification.preference_update", limiter: notificationMutationLimiter,
    validate: platformInput({ body: notificationPreferencesRequest }), handler: updatePreferences,
  });
};
