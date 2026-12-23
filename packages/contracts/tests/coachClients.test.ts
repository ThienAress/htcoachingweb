import { expect, it } from "vitest";
import { coachClientJournal, coachClientQuery, coachClientsResponse } from "../src/index.js";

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

it("kiểm ngày, khoảng tiến trình và chặn thay đổi người phụ trách", () => {
  const input = { dateKey: "2026-12-19", days: "30" };
  expect(coachClientQuery.safeParse(input).success).toBe(true);
  for (const change of [{ days: "500" }, { dateKey: "xxx" }, { trainerId: "a".repeat(24) }]) {
    expect(coachClientQuery.safeParse({ ...input, ...change }).success).toBe(false);
  }
});
