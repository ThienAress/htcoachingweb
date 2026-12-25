import {
  onlineWorkoutExerciseParams, onlineWorkoutNoteRequest, onlineWorkoutParams, onlineWorkoutQuery, onlineWorkoutResponse,
  onlineWorkoutSavedResponse, onlineWorkoutsResponse,
} from "@htcoaching/contracts";
import { check, type Client, type RequestOptions } from "./client";

export type WorkoutVideo = NonNullable<RequestOptions["video"]>;

const root = "/online-workouts";
function exercisePath(dateKey: string, exerciseId: string) {
  const params = check(onlineWorkoutExerciseParams.safeParse({ dateKey, exerciseId }));
  return root + "/" + params.dateKey + "/exercises/" + params.exerciseId;
}

export function createOnlineWorkoutsApi(request: Client) {
  return {
    async list(page: number) {
      const query = { page: String(page), limit: "20" };
      check(onlineWorkoutQuery.safeParse(query));
      return request(root + "?" + new URLSearchParams(query), onlineWorkoutsResponse);
    },
    /** Trả về null khi ngày đó không có bài tập. */
    async read(dateKey: string) {
      return request(root + "/" + check(onlineWorkoutParams.safeParse({ dateKey })).dateKey, onlineWorkoutResponse);
    },
    async saveNote(dateKey: string, exerciseId: string, note: string) {
      return request(exercisePath(dateKey, exerciseId) + "/note", onlineWorkoutSavedResponse,
        { method: "PUT", body: check(onlineWorkoutNoteRequest.safeParse({ note })) });
    },
    async saveVideo(dateKey: string, exerciseId: string, video: WorkoutVideo) {
      return request(exercisePath(dateKey, exerciseId) + "/video", onlineWorkoutSavedResponse, { method: "PUT", video });
    },
    async removeVideo(dateKey: string, exerciseId: string) {
      return request(exercisePath(dateKey, exerciseId) + "/video", onlineWorkoutSavedResponse, { method: "DELETE" });
    },
  };
}
