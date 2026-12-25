import {
  deletionPreviewResponse, notificationParams, notificationPreferencesRequest,
  notificationPreferencesResponse, notificationQuery, notificationReadResponse,
  notificationsReadAllResponse, notificationsResponse, packagesResponse, promptEligibilityResponse,
  todayParams, todayResponse, trainingQuery, trainingResponse,
  type NotificationPreferencesRequest, type NotificationQuery,
} from "@htcoaching/contracts";
import { ApiError, type Client } from "./client";

// Dùng chung cơ chế gửi và làm mới phiên cho mọi yêu cầu của khách.
export function createCustomerApi(request: Client) {
  const preferencesPath = "/notifications/preferences";
  return {
    async today(dateKey: string) {
      if (!todayParams.safeParse({ dateKey }).success) throw new ApiError();
      return request("/today/" + dateKey, todayResponse);
    },
    promptEligibility: () => request("/today/prompt-eligibility", promptEligibilityResponse),
    async training(limit = 100) {
      const query = trainingQuery.safeParse({ limit: String(limit) });
      if (!query.success) throw new ApiError();
      return request("/me/training?limit=" + query.data.limit, trainingResponse);
    },
    packages: () => request("/me/packages", packagesResponse),
    async notifications(status: NotificationQuery["status"] = "all", page = 1) {
      const params = { status, page: String(page), limit: "20" };
      if (!notificationQuery.safeParse(params).success) throw new ApiError();
      return request("/notifications?" + new URLSearchParams(params).toString(), notificationsResponse);
    },
    async read(notificationId: string) {
      if (!notificationParams.safeParse({ notificationId }).success) throw new ApiError();
      return request("/notifications/" + notificationId + "/read", notificationReadResponse, { method: "POST" });
    },
    readAll: () => request("/notifications/read-all", notificationsReadAllResponse, { method: "POST" }),
    preferences: () => request(preferencesPath, notificationPreferencesResponse),
    async savePreferences(changes: NotificationPreferencesRequest) {
      const input = notificationPreferencesRequest.safeParse(changes);
      if (!input.success) throw new ApiError();
      return request(preferencesPath, notificationPreferencesResponse, { method: "PUT", body: input.data });
    },
    deletionPreview: () => request("/me/deletion-preview", deletionPreviewResponse),
  };
}
