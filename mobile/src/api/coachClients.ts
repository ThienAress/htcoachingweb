import {
  assessmentQuery, bodyAssessmentsResponse, bookingCancelRequest, bookingResponse, busyTimesQuery, busyTimesResponse,
  coachClientAttentionQuery, coachClientAttentionResponse, coachClientParams, coachClientPhotoParams, coachClientQuery, coachClientResponse, coachClientsResponse,
  coachClientWorkoutParams, coachMealParams, coachScheduleEditRequest, coachScheduleRequest, coachSchedulesResponse,
  mealPageQuery, mealPhotoUrlResponse, workoutParams, workoutPlanListResponse, workoutPlanResponse,
  type BookingCancelRequest, type CoachScheduleEditRequest, type CoachScheduleRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/coach-clients";
const lessons = "/coach-schedules";
function lessonPath(id: string) {
  check(workoutParams.safeParse({ id }));
  return lessons + "/" + id;
}

const known = (clientId: string) => check(coachClientParams.safeParse({ clientId })).clientId;
const clientPath = (clientId: string) => root + "/" + known(clientId);

function pagination(page: number, schema: typeof mealPageQuery | typeof assessmentQuery = mealPageQuery) {
  const query = { page: String(page), limit: "20" };
  check(schema.safeParse(query));
  return "?" + new URLSearchParams(query);
}

export function createCoachClientsApi(request: Client) {
  return {
    list: () => request(root, coachClientsResponse),
    async detail(clientId: string, dateKey: string, days: number) {
      const query = { dateKey, days: String(days) };
      check(coachClientQuery.safeParse(query));
      return request(clientPath(clientId) + "?" + new URLSearchParams(query), coachClientResponse);
    },
    async attention(clientId: string, dateKey: string) {
      check(coachClientAttentionQuery.safeParse({ dateKey }));
      return request("/coach-attention-items/" + known(clientId) + "?dateKey=" + dateKey, coachClientAttentionResponse);
    },
    async link(clientId: string, journalId: string, photoId: string) {
      check(coachClientPhotoParams.safeParse({ clientId, photoId }));
      check(coachMealParams.safeParse({ journalId }));
      return request(clientPath(clientId) + "/photos/" + photoId + "/url?journalId=" + journalId, mealPhotoUrlResponse);
    },
    async plans(clientId: string, page: number) {
      return request(clientPath(clientId) + "/workout-plans" + pagination(page), workoutPlanListResponse);
    },
    async plan(clientId: string, planId: string) {
      check(coachClientWorkoutParams.safeParse({ clientId, planId }));
      return request(clientPath(clientId) + "/workout-plans/" + planId, workoutPlanResponse);
    },
    async assessments(clientId: string, page: number) {
      return request(clientPath(clientId) + "/body-assessments" + pagination(page, assessmentQuery), bodyAssessmentsResponse);
    },
    async schedules(page: number) {
      return request(lessons + pagination(page), coachSchedulesResponse);
    },
    async busy(occurrenceDateKey: string) {
      check(busyTimesQuery.safeParse({ occurrenceDateKey }));
      return request(lessons + "/busy-times?occurrenceDateKey=" + occurrenceDateKey, busyTimesResponse);
    },
    async book(input: CoachScheduleRequest) {
      return request(lessons, bookingResponse, { method: "POST", body: check(coachScheduleRequest.safeParse(input)) });
    },
    async editLesson(id: string, input: CoachScheduleEditRequest) {
      return request(lessonPath(id), bookingResponse, { method: "PUT", body: check(coachScheduleEditRequest.safeParse(input)) });
    },
    async cancelLesson(id: string, input: BookingCancelRequest) {
      return request(lessonPath(id), bookingResponse, { method: "DELETE", body: check(bookingCancelRequest.safeParse(input)) });
    },
  };
}
