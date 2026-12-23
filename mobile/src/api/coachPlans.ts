import {
  coachMealCommentRequest, coachPlanAssessmentRequest, coachPlanCopyRequest, coachPlanEditRequest, coachPlanQuery,
  coachPlanRemovedResponse, coachPlanRequest, coachPlanResponse, coachPlansResponse, commentResponse, commentThreadResponse,
  mealPageQuery, workoutParams,
  type CoachMealCommentRequest, type CoachPlanAssessmentRequest, type CoachPlanCopyRequest, type CoachPlanEditRequest,
  type CoachPlanRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/coach-workout-plans";

function planPath(id: string) {
  check(workoutParams.safeParse({ id }));
  return root + "/" + id;
}

export function createCoachPlansApi(request: Client) {
  return {
    async list(page: number, { search, clientId }: { search?: string; clientId?: string } = {}) {
      const query = { page: String(page), limit: "20", ...(search && { search }), ...(clientId && { clientId }) };
      check(coachPlanQuery.safeParse(query));
      return request(root + "?" + new URLSearchParams(query), coachPlansResponse);
    },
    async read(id: string) {
      return request(planPath(id), coachPlanResponse);
    },
    async create(input: CoachPlanRequest) {
      return request(root, coachPlanResponse, { method: "POST", body: check(coachPlanRequest.safeParse(input)) });
    },
    async edit(id: string, input: CoachPlanEditRequest) {
      return request(planPath(id), coachPlanResponse, { method: "PUT", body: check(coachPlanEditRequest.safeParse(input)) });
    },
    async assess(id: string, input: CoachPlanAssessmentRequest) {
      return request(planPath(id) + "/assessment", coachPlanResponse,
        { method: "PUT", body: check(coachPlanAssessmentRequest.safeParse(input)) });
    },
    async copy(id: string, input: CoachPlanCopyRequest) {
      return request(planPath(id) + "/duplicate", coachPlanResponse,
        { method: "POST", body: check(coachPlanCopyRequest.safeParse(input)) });
    },
    async remove(id: string) {
      return request(planPath(id), coachPlanRemovedResponse, { method: "DELETE" });
    },
    async comments(id: string, page: number) {
      const query = { page: String(page), limit: "20" };
      check(mealPageQuery.safeParse(query));
      return request(planPath(id) + "/comments?" + new URLSearchParams(query), commentThreadResponse);
    },
    async comment(id: string, input: CoachMealCommentRequest) {
      return request(planPath(id) + "/comments", commentResponse,
        { method: "POST", body: check(coachMealCommentRequest.safeParse(input)) });
    },
  };
}
