import {
  mealScanKey, mealScanQuotaResponse, mealScanRequest, mealScanResponse, type MealScanRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export function createMealScansApi(request: Client) {
  return {
    quota: () => request("/meal-scan-quotas/me", mealScanQuotaResponse),
    async analyze(uri: string, key: string, data: MealScanRequest) {
      const clientKey = check(mealScanKey.safeParse(key));
      const scan = check(mealScanRequest.safeParse(data));
      return request("/meal-scans", mealScanResponse, { method: "POST", photo: { uri, clientKey, scan } });
    },
  };
}
