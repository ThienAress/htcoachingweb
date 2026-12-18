import {
  habitCreateRequest, habitListResponse, habitParams, habitResponse, habitStatusRequest, habitUpdateRequest,
  journalCorrectionRequest, journalDayResponse, journalSaveRequest, journalSubmitRequest, journalTimelineResponse,
  todayParams, wellnessTargetResponse,
  type HabitCreateRequest, type HabitStatusRequest, type HabitUpdateRequest,
  type JournalCorrectionRequest, type JournalSaveRequest, type JournalSubmitRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const date = (dateKey: string) => check(todayParams.safeParse({ dateKey })).dateKey;
const dayPath = (key: string) => "/daily-journals/" + date(key);
const habits = "/coaching-habits";
const habitPath = (id: string) => habits + "/" + check(habitParams.safeParse({ id })).id;

export function createJournalApi(request: Client) {
  return {
    async day(key: string) {
      return request(dayPath(key), journalDayResponse);
    },
    async save(key: string, input: JournalSaveRequest) {
      return request(dayPath(key), journalDayResponse, {
        method: "PUT", body: check(journalSaveRequest.safeParse(input)),
      });
    },
    async submit(key: string, input: JournalSubmitRequest) {
      return request(dayPath(key) + "/submit", journalDayResponse, {
        method: "POST", body: check(journalSubmitRequest.safeParse(input)),
      });
    },
    async correct(key: string, input: JournalCorrectionRequest) {
      return request(dayPath(key) + "/corrections", journalDayResponse, {
        method: "POST", body: check(journalCorrectionRequest.safeParse(input)),
      });
    },
    async timeline(key: string) {
      return request(dayPath(key) + "/timeline", journalTimelineResponse);
    },
    async target(key: string) {
      return request("/wellness-targets/me?dateKey=" + date(key), wellnessTargetResponse);
    },
    async habits(key: string) {
      return request(habits + "/me?dateKey=" + date(key), habitListResponse);
    },
    async createHabit(input: HabitCreateRequest) {
      return request(habits, habitResponse, { method: "POST", body: check(habitCreateRequest.safeParse(input)) });
    },
    async updateHabit(id: string, input: HabitUpdateRequest) {
      return request(habitPath(id), habitResponse, {
        method: "PUT", body: check(habitUpdateRequest.safeParse(input)),
      });
    },
    async changeStatus(id: string, input: HabitStatusRequest) {
      return request(habitPath(id) + "/status", habitResponse, {
        method: "POST", body: check(habitStatusRequest.safeParse(input)),
      });
    },
  };
}
