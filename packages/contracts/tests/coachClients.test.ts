import { expect, it } from "vitest";
import {
  coachClientAttentionQuery, coachClientAttentionResponse, coachClientJournal, coachClientQuery, coachClientsResponse, coachScheduleEditRequest, coachScheduleRequest,
} from "../src/index.js";

it("hồ sơ chỉ có tám chỉ số web hiển thị, loại chi tiết riêng và liên hệ", () => {
  const wellness = {
    sleepHours: 7, waterMl: 2000, steps: 7000, energy: 9,
    hunger: 2, stress: 1, soreness: 2, pain: 0,
  };
  const journal = { wellness, sharedNote: "Đã tập" };
  expect(coachClientJournal.safeParse(journal).success).toBe(true);
  expect(coachClientJournal.safeParse({ ...journal, wellness: { ...wellness, painArea: "riêng" } }).success).toBe(false);
  expect(coachClientJournal.safeParse({ ...journal, private: "riêng" }).success).toBe(false);
  const client = { name: "An", id: "a".repeat(24), sessions: 8 };
  expect(coachClientsResponse.safeParse({ success: true, data: [client] }).success).toBe(true);
  for (const extra of [{ email: "x@example.com" }, { phone: "123456789" }]) {
    expect(coachClientsResponse.safeParse({ success: true, data: [{ ...client, ...extra }] }).success).toBe(false);
  }
});

it("HLV đặt buổi cần khách, loại bài và giờ theo bước 15 phút, không nhận người phụ trách khác", () => {
  const input = {
    clientRequestId: "2f1c9a53-4f0e-4a57-9d0e-5f6f3f0a7b11", clientId: "a".repeat(24), occurrenceDateKey: "2026-12-25",
    startTime: "17:30", endTime: "19:00", exerciseType: " Gym ", notes: "",
  };
  expect(coachScheduleRequest.parse(input).exerciseType).toBe("Gym");
  for (const change of [
    { exerciseType: "  " }, { exerciseType: "x".repeat(51) }, { startTime: "17:20" }, { clientId: "abc" },
    { trainerId: "b".repeat(24) }, { color: "#ffffff" }, { notes: "x".repeat(201) },
  ]) expect(coachScheduleRequest.safeParse({ ...input, ...change }).success).toBe(false);
  expect(coachScheduleEditRequest.safeParse(input).success).toBe(false);
  expect(coachScheduleEditRequest.safeParse({ ...input, revision: 0 }).success).toBe(true);
});

it("mục cần chú ý chỉ có loại cảm nhận, ngày và số ngày, không kèm điểm hay mã nhật ký", () => {
  const item = { code: "pain_high", dateKey: "2026-12-19", count: 2 };
  const valid = (change: object) => coachClientAttentionResponse.safeParse({ success: true, data: [{ ...item, ...change }] }).success;
  expect(valid({})).toBe(true);
  for (const change of [{ code: "sleep_low" }, { count: 0 }, { count: 8 }, { targetId: "a".repeat(24) }, { value: 9 }]) expect(valid(change)).toBe(false);
  expect(coachClientAttentionQuery.safeParse({ dateKey: "2026-12-19" }).success).toBe(true);
  expect(coachClientAttentionQuery.safeParse({ dateKey: "2026-12-19", days: "30" }).success).toBe(false);
});

it("kiểm ngày, khoảng tiến trình và chặn thay đổi người phụ trách", () => {
  const input = { dateKey: "2026-12-19", days: "30" };
  expect(coachClientQuery.safeParse(input).success).toBe(true);
  for (const change of [{ days: "500" }, { dateKey: "xxx" }, { trainerId: "a".repeat(24) }]) {
    expect(coachClientQuery.safeParse({ ...input, ...change }).success).toBe(false);
  }
});
