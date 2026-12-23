import {
  selfAssessmentCompletedResponse, selfAssessmentDraftRequest, selfAssessmentDraftResponse, selfAssessmentParams,
  selfAssessmentQuery, selfAssessmentResponse, selfAssessmentsResponse, type SelfAssessmentDraftRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/self-assessments";

export function createSelfAssessmentsApi(request: Client) {
  return {
    read: () => request(root + "/me", selfAssessmentResponse),
    async list(page: number) {
      const query = check(selfAssessmentQuery.safeParse({ page: String(page) }));
      return request(root + "?" + new URLSearchParams(query as Record<string, string>), selfAssessmentsResponse);
    },
    async saveDraft(input: SelfAssessmentDraftRequest) {
      return request(root + "/me/draft", selfAssessmentDraftResponse,
        { method: "PUT", body: check(selfAssessmentDraftRequest.safeParse(input)) });
    },
    async submit(id: string) {
      return request(root + "/" + check(selfAssessmentParams.safeParse({ id })).id + "/submit", selfAssessmentCompletedResponse,
        { method: "POST" });
    },
  };
}
