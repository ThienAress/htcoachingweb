import { expect, it } from "vitest";
import { coachOnlineWorkoutQuery, coachOnlineWorkoutRequest, coachOnlineWorkoutResponse } from "../src/index.js";

const id = "a".repeat(24);
const exercise = { id: null, name: " Goblet Squat ", sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "" };
const input = { revision: null, title: "Thân dưới", note: "", exercises: [exercise] };
const valid = (change: object) => coachOnlineWorkoutRequest.safeParse({ ...input, ...change }).success;
const withExercise = (change: object) => valid({ exercises: [{ ...exercise, ...change }] });

it("nhận buổi mới, bài đã có mã và đường dẫn video như web", () => {
  expect(coachOnlineWorkoutRequest.parse(input).exercises[0]!.name).toBe("Goblet Squat");
  expect(valid({ revision: 3, exercises: [{ ...exercise, id }, exercise] })).toBe(true);
  for (const videoUrl of ["https://youtu.be/abcdefghijk", "http://example.com/a.mp4", "/uploads/demo.mp4", ""]) {
    expect(withExercise({ videoUrl }), videoUrl).toBe(true);
  }
});

it("từ chối thiếu tên, số hiệp sai, đường dẫn lạ, bài trùng mã và trường của máy chủ", () => {
  for (const change of [
    { title: " " }, { title: "x".repeat(161) }, { note: "x".repeat(5001) }, { revision: -1 }, { revision: undefined },
    { exercises: [] }, { exercises: Array.from({ length: 51 }, () => exercise) }, { trainerId: id },
    { exercises: [{ ...exercise, id }, { ...exercise, id }] },
  ]) expect(valid(change), JSON.stringify(change).slice(0, 80)).toBe(false);
  for (const change of [
    { name: "" }, { sets: 0 }, { sets: 21 }, { sets: 2.5 }, { sets: "4" }, { reps: "x".repeat(51) }, { rest: "x".repeat(51) },
    { videoUrl: "youtube.com/abc" }, { videoUrl2: "javascript:alert(1)" }, { videoUrl: "https://a b" }, { completed: true },
    { feedbackVideoUrl: "https://example.com/a.mp4" },
  ]) expect(withExercise(change), JSON.stringify(change).slice(0, 80)).toBe(false);
});

it("danh sách cần mã khách. Kết quả đọc có thể trống và không lộ mã HLV hay khách", () => {
  expect(coachOnlineWorkoutQuery.safeParse({ clientId: id, page: "1", limit: "20" }).success).toBe(true);
  expect(coachOnlineWorkoutQuery.safeParse({ page: "1" }).success).toBe(false);
  expect(coachOnlineWorkoutResponse.safeParse({ success: true, data: null }).success).toBe(true);
  const saved = {
    dateKey: "2026-12-24", revision: 0, title: "Thân dưới", note: "", completed: false, feedback: "",
    exercises: [{ ...exercise, id, completed: true, feedback: "", feedbackVideoUrl: null }],
  };
  expect(coachOnlineWorkoutResponse.safeParse({ success: true, data: saved }).success).toBe(true);
  expect(coachOnlineWorkoutResponse.safeParse({ success: true, data: { ...saved, trainerId: id } }).success).toBe(false);
});
