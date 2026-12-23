import {
  coachGoalParams, coachHabitArchiveRequest, coachHabitEditRequest, coachHabitQuery, coachHabitRequest,
  coachTargetRequest, coachTargetResponse, habitListResponse, habitParams, habitResponse,
  type CoachHabitArchiveRequest, type CoachHabitEditRequest, type CoachHabitRequest, type CoachTargetRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const habits = "/coach-habits";
const targetPath = (clientId: string) => "/coach-wellness-targets/" + check(coachGoalParams.safeParse({ clientId })).clientId;
const habitPath = (id: string) => habits + "/" + check(habitParams.safeParse({ id })).id;

export function createCoachGoalsApi(request: Client) {
  return {
    async target(clientId: string) {
      return request(targetPath(clientId), coachTargetResponse);
    },
    async saveTarget(clientId: string, input: CoachTargetRequest) {
      return request(targetPath(clientId), coachTargetResponse,
        { method: "PUT", body: check(coachTargetRequest.safeParse(input)) });
    },
    async habits(clientId: string, dateKey: string) {
      return request(habits + "?" + new URLSearchParams(check(coachHabitQuery.safeParse({ clientId, dateKey }))), habitListResponse);
    },
    async createHabit(input: CoachHabitRequest) {
      return request(habits, habitResponse, { method: "POST", body: check(coachHabitRequest.safeParse(input)) });
    },
    async editHabit(id: string, input: CoachHabitEditRequest) {
      return request(habitPath(id), habitResponse, { method: "PUT", body: check(coachHabitEditRequest.safeParse(input)) });
    },
    async archiveHabit(id: string, input: CoachHabitArchiveRequest) {
      return request(habitPath(id) + "/archive", habitResponse,
        { method: "POST", body: check(coachHabitArchiveRequest.safeParse(input)) });
    },
  };
}
