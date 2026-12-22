import {
  bookingCancelRequest, bookingEditRequest, bookingRequest, bookingResponse,
  busyTimesQuery, busyTimesResponse, exerciseDetailResponse, exerciseListResponse, exerciseQuery,
  trainingWeekQuery, trainingWeekResponse, workoutParams, workoutPlanListResponse, workoutPlanQuery,
  workoutPlanResponse, type BookingRequest, type BookingCancelRequest, type BookingEditRequest, type ExerciseQuery,
  exerciseSuggestionRequest, exerciseSuggestionResponse,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

function record(id: string) {
  check(workoutParams.safeParse({ id }));
  return "/" + id;
}

export function createWorkoutsApi(request: Client) {
  return {
    async plans(page: number) {
      const query = { page: String(page), limit: "20" };
      check(workoutPlanQuery.safeParse(query));
      return request("/workout-plans/me?" + new URLSearchParams(query), workoutPlanListResponse);
    },
    async plan(id: string) {
      return request("/workout-plans" + record(id), workoutPlanResponse);
    },
    async exercises(page: number, filters: ExerciseQuery) {
      const query = check(exerciseQuery.safeParse({ ...filters, page: String(page), limit: "20", view: "library" }));
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
      return request("/exercises?" + params, exerciseListResponse);
    },
    async exercise(id: string) {
      return request("/exercises" + record(id), exerciseDetailResponse);
    },
    async suggest(name: string) {
      return request("/exercise-suggestions", exerciseSuggestionResponse, {
        method: "POST", body: check(exerciseSuggestionRequest.safeParse({ name })),
      });
    },
    async week(dateKey: string) {
      check(trainingWeekQuery.safeParse({ dateKey }));
      return request("/training-bookings/me?dateKey=" + dateKey, trainingWeekResponse);
    },
    async busy(occurrenceDateKey: string) {
      check(busyTimesQuery.safeParse({ occurrenceDateKey }));
      return request("/training-bookings/busy-times?occurrenceDateKey=" + occurrenceDateKey, busyTimesResponse);
    },
    async book(input: BookingRequest) {
      return request("/training-bookings", bookingResponse, {
        method: "POST", body: check(bookingRequest.safeParse(input)),
      });
    },
    async edit(id: string, input: BookingEditRequest) {
      return request("/training-bookings" + record(id), bookingResponse, {
        method: "PUT", body: check(bookingEditRequest.safeParse(input)),
      });
    },
    async cancel(id: string, input: BookingCancelRequest) {
      return request("/training-bookings" + record(id), bookingResponse, {
        method: "DELETE", body: check(bookingCancelRequest.safeParse(input)),
      });
    },
  };
}
