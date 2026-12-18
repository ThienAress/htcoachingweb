import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  habitCreateRequest, habitStatusRequest, habitUpdateRequest, journalCorrectionRequest,
  journalSaveRequest, journalSubmitRequest, journalTimelineResponse, wellnessTargetResponse,
} from "../src/index.js";

const command = { requestId: randomUUID(), expectedRevision: 0 };
const habitId = "a".repeat(24);
const mark = { habitId, status: "completed" };

it("chỉ cập nhật chỉ số, ghi chú chia sẻ và thói quen đúng giới hạn", () => {
  const wellness = { sleepHours: 0, waterMl: 20000, pain: 0, energy: 10, hunger: null, steps: 200000 };
  const valid = { ...command, patch: { wellness, notes: { shared: "Ổn" } } };
  expect(journalSaveRequest.safeParse(valid).success).toBe(true);
  expect(journalSubmitRequest.safeParse(command).success).toBe(true);
  expect(journalCorrectionRequest.safeParse({ ...valid, reason: "a".repeat(501) }).success).toBe(false);
  for (const patch of [
    {}, { wellness: {} }, { nutrition: {} }, { notes: { private: "x" } },
    { wellness: { steps: 0.5 } }, { wellness: { sleepHours: 24.1 } },
    { wellness: { pain: -1 } }, { wellness: { hunger: 0 } }, { wellness: { stress: 11 } },
    { wellness: { waterMl: 20001 } }, { wellness: { painArea: "x".repeat(121) } },
    { notes: { shared: "a".repeat(2001) } }, { habitCompletions: [mark, mark] },
    { habitCompletions: Array(21).fill(mark) }, { habitCompletions: [{ ...mark, status: "pending" }] },
  ]) expect(journalSaveRequest.safeParse({ ...command, patch }).success).toBe(false);
  expect(journalSaveRequest.safeParse({ ...valid, clientId: habitId }).success).toBe(false);
});

it("kiểm lịch, số lần sửa và trạng thái thói quen", () => {
  const schedule = { startDateKey: "2026-12-01", endDateKey: null, daysOfWeek: [0, 6] };
  const create = { requestId: randomUUID(), title: "Đi bộ", category: "movement", schedule };
  expect(habitCreateRequest.safeParse(create).success).toBe(true);
  for (const change of [{ daysOfWeek: [] }, { daysOfWeek: [1, 1] }, { daysOfWeek: [7] },
    { endDateKey: "2026-11-30" }, { startDateKey: "2026-02-29" }]) {
    expect(habitCreateRequest.safeParse({ ...create, schedule: { ...schedule, ...change } }).success).toBe(false);
  }
  expect(habitUpdateRequest.safeParse({ ...create, expectedVersion: 0 }).success).toBe(false);
  expect(habitStatusRequest.safeParse({ requestId: randomUUID(), expectedVersion: 1, status: "paused" }).success).toBe(true);
});

it("bỏ dữ liệu nội bộ khỏi hợp đồng mục tiêu và lịch sử", () => {
  expect(wellnessTargetResponse.safeParse({ success: true, data: null }).success).toBe(true);
  const event = { id: "event", label: "Đã gửi", at: new Date().toISOString(), actorRole: "user" };
  expect(journalTimelineResponse.safeParse({ success: true, data: [event] }).success).toBe(true);
  expect(journalTimelineResponse.safeParse({ success: true, data: [{ ...event, metadata: {} }] }).success).toBe(false);
});
