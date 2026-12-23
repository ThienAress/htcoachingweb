import {
  coachAssessmentClientParams, coachAssessmentParams, coachAssessmentPublishRequest, coachAssessmentQuery,
  coachAssessmentReadResponse, coachAssessmentResponse, coachAssessmentSaveRequest,
  type CoachAssessmentPublishRequest, type CoachAssessmentSaveRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const base = "/coach-body-assessments/";
function weekPath(clientId: string, weekStartDateKey: string) {
  const params = check(coachAssessmentParams.safeParse({ clientId, weekStartDateKey }));
  return base + params.clientId + "/" + params.weekStartDateKey;
}

export function createCoachAssessmentsApi(request: Client) {
  return {
    /** Không truyền kỳ thì máy chủ mở kỳ hiện tại. */
    async read(clientId: string, weekStartDateKey?: string) {
      const path = base + check(coachAssessmentClientParams.safeParse({ clientId })).clientId;
      const query = check(coachAssessmentQuery.safeParse({ weekStartDateKey }));
      return request(query.weekStartDateKey ? path + "?" + new URLSearchParams({ weekStartDateKey: query.weekStartDateKey }) : path,
        coachAssessmentReadResponse);
    },
    async save(clientId: string, week: string, input: CoachAssessmentSaveRequest) {
      return request(weekPath(clientId, week), coachAssessmentResponse,
        { method: "PUT", body: check(coachAssessmentSaveRequest.safeParse(input)) });
    },
    async publish(clientId: string, week: string, input: CoachAssessmentPublishRequest) {
      return request(weekPath(clientId, week) + "/publish", coachAssessmentResponse,
        { method: "POST", body: check(coachAssessmentPublishRequest.safeParse(input)) });
    },
  };
}
