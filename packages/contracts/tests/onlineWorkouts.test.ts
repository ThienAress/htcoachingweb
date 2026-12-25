import { expect, it } from "vitest";
import {
  onlineWorkoutExerciseParams, onlineWorkoutNoteRequest, onlineWorkoutParams, onlineWorkoutResponse, onlineWorkoutSavedResponse,
} from "../src/index.js";

const id = "a".repeat(24);
const day = {
  id, dateKey: "2026-12-24", title: "Thân dưới", note: "", coachName: "HLV Nam", completed: false,
  exercises: [{
    id, name: "Goblet Squat", sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "",
    completed: false, feedback: "", feedbackVideoUrl: null,
  }],
};

it("ngày chưa có bài trả null, còn sau khi ghi thì luôn có buổi", () => {
  expect(onlineWorkoutResponse.safeParse({ success: true, data: null }).success).toBe(true);
  expect(onlineWorkoutResponse.safeParse({ success: true, data: day }).success).toBe(true);
  expect(onlineWorkoutSavedResponse.safeParse({ success: true, data: day }).success).toBe(true);
  expect(onlineWorkoutSavedResponse.safeParse({ success: true, data: null }).success).toBe(false);
});

it("chặn trường thừa và video không phải https", () => {
  for (const change of [{ trainerId: id }, { revision: 1 }, { exercises: [{ ...day.exercises[0], feedbackVideoUrl: "http://a.b/c" }] }]) {
    expect(onlineWorkoutResponse.safeParse({ success: true, data: { ...day, ...change } }).success).toBe(false);
  }
});

it("kiểm ngày, mã bài và độ dài cảm nhận", () => {
  expect(onlineWorkoutParams.safeParse({ dateKey: "2026-02-30" }).success).toBe(false);
  expect(onlineWorkoutExerciseParams.safeParse({ dateKey: "2026-12-24", exerciseId: "x" }).success).toBe(false);
  expect(onlineWorkoutNoteRequest.safeParse({ note: "" }).success).toBe(true);
  expect(onlineWorkoutNoteRequest.safeParse({ note: "a".repeat(2001) }).success).toBe(false);
  expect(onlineWorkoutNoteRequest.safeParse({ note: "Tốt", completed: true }).success).toBe(false);
});
