import {
  notificationParams, notificationPreferencesRequest, notificationQuery, todayParams, trainingQuery,
} from "@htcoaching/contracts";
import {
  getPackages, getPreferences, getPrompt, getToday, getTraining, listNotifications,
  readAllNotifications, readNotification, updatePreferences,
} from "../../controllers/v1/customer.v1.controller.js";
import {
  v1IpLimiter, v1ReadLimiter,
  notificationMutationLimiter, todayDashboardReadLimiter,
} from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput, validateV1 } from "./validate.js";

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
    operation: "checkin.me", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1({ query: trainingQuery }), handler: getTraining,
  });
  defineRoute(router, {
    method: "get", path: "/me/packages", auth: "bearer",
    operation: "package.me", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), handler: getPackages,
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
