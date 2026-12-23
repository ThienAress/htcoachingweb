import {
  coachMealCommentRequest, coachOnlineWorkoutParams, coachOnlineWorkoutQuery, coachOnlineWorkoutRemovedResponse,
  coachOnlineWorkoutRequest, coachOnlineWorkoutResponse, coachOnlineWorkoutsResponse, commentResponse, commentThreadResponse, mealPageQuery,
  type CoachMealCommentRequest, type CoachOnlineWorkoutRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/coach-online-workouts";
function dayPath(clientId: string, dateKey: string) {
  const params = check(coachOnlineWorkoutParams.safeParse({ clientId, dateKey }));
  return root + "/" + params.clientId + "/" + params.dateKey;
}

export function createCoachOnlineApi(request: Client) {
  return {
    async list(clientId: string, page: number) {
      const query = { clientId, page: String(page), limit: "20" };
      check(coachOnlineWorkoutQuery.safeParse(query));
      return request(root + "?" + new URLSearchParams(query), coachOnlineWorkoutsResponse);
    },
    /** Trả về null khi ngày đó chưa có bài tập. */
    async read(clientId: string, dateKey: string) {
      return request(dayPath(clientId, dateKey), coachOnlineWorkoutResponse);
    },
    async save(clientId: string, dateKey: string, input: CoachOnlineWorkoutRequest) {
      return request(dayPath(clientId, dateKey), coachOnlineWorkoutResponse,
        { method: "PUT", body: check(coachOnlineWorkoutRequest.safeParse(input)) });
    },
    async remove(clientId: string, dateKey: string) {
      return request(dayPath(clientId, dateKey), coachOnlineWorkoutRemovedResponse, { method: "DELETE" });
    },
    async comments(clientId: string, dateKey: string, page: number) {
      const query = { page: String(page), limit: "20" };
      check(mealPageQuery.safeParse(query));
      return request(dayPath(clientId, dateKey) + "/comments?" + new URLSearchParams(query), commentThreadResponse);
    },
    async comment(clientId: string, dateKey: string, input: CoachMealCommentRequest) {
      return request(dayPath(clientId, dateKey) + "/comments", commentResponse,
        { method: "POST", body: check(coachMealCommentRequest.safeParse(input)) });
    },
  };
}
