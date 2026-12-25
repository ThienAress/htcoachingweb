import { expect, it } from "vitest";
import {
  coachHabitArchiveRequest, coachHabitEditRequest, coachHabitRequest, coachTargetRequest, coachTargetResponse,
} from "../src/index.js";

const requestId = "2f1c9a53-4f0e-4a57-9d0e-5f6f3f0a7b11";

it("mục tiêu theo giới hạn của web, không nhận người đặt hay khách khác trong nội dung", () => {
  const input = {
    requestId, expectedVersion: 0, note: " Ngủ sớm ", targets: { sleepHours: 7.5, waterMl: 2500, steps: 8000 },
  };
  expect(coachTargetRequest.parse(input).note).toBe("Ngủ sớm");
  for (const targets of [{ sleepHours: 0.5 }, { sleepHours: 25 }, { waterMl: 200 }, { waterMl: 300.5 }, { steps: 99 }, { steps: 200001 }]) {
    expect(coachTargetRequest.safeParse({ ...input, targets: { ...input.targets, ...targets } }).success).toBe(false);
  }
  for (const change of [{ expectedVersion: -1 }, { note: "x".repeat(501) }, { clientId: "a".repeat(24) }, { requestId: "1" }]) {
    expect(coachTargetRequest.safeParse({ ...input, ...change }).success).toBe(false);
  }
  const data = { version: 1, targets: input.targets, note: "" };
  expect(coachTargetResponse.safeParse({ success: true, data }).success).toBe(true);
  expect(coachTargetResponse.safeParse({ success: true, data: null }).success).toBe(true);
  expect(coachTargetResponse.safeParse({ success: true, data: { ...data, updatedByRole: "trainer" } }).success).toBe(false);
});

it("giao thói quen cần khách, tên và ngày trong tuần, không nhận quyền xem hay khoảng ngày tự đặt", () => {
  const input = {
    requestId, clientId: "a".repeat(24), dateKey: "2026-12-23", title: "Đi bộ", description: "", category: "movement",
    daysOfWeek: [0, 2, 4],
  };
  expect(coachHabitRequest.safeParse(input).success).toBe(true);
  for (const change of [
    { title: "  " }, { title: "x".repeat(101) }, { description: "x".repeat(501) }, { category: "sleep" }, { daysOfWeek: [] },
    { daysOfWeek: [1, 1] }, { daysOfWeek: [7] }, { dateKey: "23/12/2026" }, { visibility: "private" }, { endDateKey: "2027-01-01" },
    { target: 5 }, { clientId: "abc" },
  ]) expect(coachHabitRequest.safeParse({ ...input, ...change }).success).toBe(false);
  const { clientId, ...edit } = input;
  expect(coachHabitEditRequest.safeParse(edit).success).toBe(false);
  expect(coachHabitEditRequest.safeParse({ ...edit, expectedVersion: 1 }).success).toBe(true);
  expect(coachHabitEditRequest.safeParse({ ...edit, expectedVersion: 1, clientId }).success).toBe(false);
  expect(coachHabitArchiveRequest.safeParse({ requestId, expectedVersion: 1 }).success).toBe(true);
  expect(coachHabitArchiveRequest.safeParse({ requestId, expectedVersion: 1, status: "active" }).success).toBe(false);
});
