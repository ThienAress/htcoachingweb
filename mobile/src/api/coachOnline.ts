import {
  coachOnlineWorkoutParams, coachOnlineWorkoutQuery, coachOnlineWorkoutRemovedResponse, coachOnlineWorkoutRequest,
  coachOnlineWorkoutResponse, coachOnlineWorkoutsResponse, type CoachOnlineWorkoutRequest,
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
  };
}
