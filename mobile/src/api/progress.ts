import {
  assessmentQuery, bodyAssessmentsResponse, progressQuery, progressResponse, weeklyCheckinResponse,
  weeklyCorrectionRequest, weeklyHistoryQuery, weeklyHistoryResponse, weeklyParams, weeklyPeriodsResponse,
  weeklySaveRequest, weeklySubmitRequest,
  type ProgressDays, type WeeklyCorrectionRequest, type WeeklySaveRequest, type WeeklySubmitRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

function weeklyPath(weekStartDateKey: string) {
  check(weeklyParams.safeParse({ weekStartDateKey }));
  return "/weekly-checkins/" + weekStartDateKey;
}

export function createProgressApi(request: Client) {
  return {
    periods: () => request("/weekly-checkins/me", weeklyPeriodsResponse),
    async week(key: string) {
      return request(weeklyPath(key), weeklyCheckinResponse);
    },
    async save(key: string, input: WeeklySaveRequest) {
      return request(weeklyPath(key), weeklyCheckinResponse, {
        method: "PUT", body: check(weeklySaveRequest.safeParse(input)),
      });
    },
    async submit(key: string, input: WeeklySubmitRequest) {
      return request(weeklyPath(key) + "/submit", weeklyCheckinResponse, {
        method: "POST", body: check(weeklySubmitRequest.safeParse(input)),
      });
    },
    async correct(key: string, input: WeeklyCorrectionRequest) {
      return request(weeklyPath(key) + "/corrections", weeklyCheckinResponse, {
        method: "POST", body: check(weeklyCorrectionRequest.safeParse(input)),
      });
    },
    async history(key: string, page = 1) {
      const params = { page: String(page), limit: "20" };
      check(weeklyHistoryQuery.safeParse(params));
      return request(weeklyPath(key) + "/revisions?" + new URLSearchParams(params), weeklyHistoryResponse);
    },
    async summary(days: ProgressDays) {
      check(progressQuery.safeParse({ days: String(days) }));
      return request("/progress?days=" + days, progressResponse);
    },
    async assessments(page = 1) {
      const params = { page: String(page), limit: "20" };
      check(assessmentQuery.safeParse(params));
      return request("/body-assessments?" + new URLSearchParams(params), bodyAssessmentsResponse);
    },
  };
}
