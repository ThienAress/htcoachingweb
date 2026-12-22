import {
  notificationParams,
  notificationPreferencesRequest,
  notificationPreferencesResponse,
  notificationQuery,
  notificationsReadAllResponse,
} from "@htcoaching/contracts";
import api from "../utils/api";
import { validateResponse } from "./validateResponse";

export const listNotifications = (params = {}) => {
  // Axios gửi page và limit dưới dạng chuỗi trong URL.
  const query = { ...params };
  if (params.page !== undefined) query.page = String(params.page);
  if (params.limit !== undefined) query.limit = String(params.limit);
  notificationQuery.parse(query);
  return api.get("/notifications", { params });
};

export const markNotificationRead = (notificationId) =>
  api.post(
    "/notifications/" + encodeURIComponent(notificationParams.shape.notificationId.parse(notificationId)) + "/read",
  );

export const markAllNotificationsRead = () =>
  api.post("/notifications/read-all").then(validateResponse(notificationsReadAllResponse));

export const getNotificationPreferences = () =>
  api.get("/notifications/preferences").then(validateResponse(notificationPreferencesResponse));

export const updateNotificationPreferences = (payload) =>
  api.put("/notifications/preferences", notificationPreferencesRequest.parse(payload))
    .then(validateResponse(notificationPreferencesResponse));
