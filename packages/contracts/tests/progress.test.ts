import { randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import {
  assessmentQuery, progressQuery, weeklyParams, weeklySaveRequest, weeklyCorrectionRequest,
  weeklyHistoryQuery, weeklySubmitRequest, weeklyHistoryResponse,
} from "../src/index.js";

it("chỉ chấp nhận sáu số đo của khách, đúng giới hạn và lý do khi cập nhật", () => {
  const command = { expectedRevision: 1, requestId: randomUUID() };
  const input = (body: object) => ({ ...command, patch: { body } });
  const valid = input({
    weightKg: 30, waistCm: 300, hipCm: 30, abdomenCm: null,
    bodyFatPercent: 1, skeletalMusclePercent: 80,
  });
  expect(weeklySaveRequest.safeParse(valid).success).toBe(true);
  expect(weeklySubmitRequest.safeParse(command).success).toBe(true);
  expect(weeklySubmitRequest.safeParse(valid).success).toBe(false);
  for (const reason of ["  ab  ", "x".repeat(501), undefined]) {
    expect(weeklyCorrectionRequest.safeParse({ ...valid, reason }).success).toBe(false);
  }
  expect(weeklyCorrectionRequest.safeParse({ ...valid, reason: "Đo lại" }).success).toBe(true);
  for (const body of [{}, { hipCm: 29.9 }, { weightKg: 351 }, { waistHipRatio: 1 }, { bodyFatPercent: 81 },
    { abdomenCm: 310 }, { note: "x" }, { trainerReview: {} }, { energy: 5 }]) {
    expect(weeklySaveRequest.safeParse(input(body)).success).toBe(false);
  }
  expect(weeklyParams.safeParse({ weekStartDateKey: "2026-02-29" }).success).toBe(false);
});

it("chặn khoảng ngày sai, phân trang quá giới hạn và dữ liệu lịch sử ngoài DTO", () => {
  for (const days of ["7", "30", "90", "180"]) expect(progressQuery.safeParse({ days }).success).toBe(true);
  for (const query of [{}, { days: "14" }, { days: "7", clientId: "x" }]) {
    expect(progressQuery.safeParse(query).success).toBe(false);
  }
  expect(assessmentQuery.safeParse({ page: "100000", limit: "100" }).success).toBe(true);
  expect(assessmentQuery.safeParse({ page: "100001" }).success).toBe(false);
  expect(assessmentQuery.safeParse({ limit: "101" }).success).toBe(false);
  expect(weeklyHistoryQuery.safeParse({ limit: "51" }).success).toBe(false);
  const row = { action: "review", changedAt: new Date().toISOString(), reason: "", changes: [] };
  const history = (item: object) => ({ success: true, data: { items: [item], page: 1, limit: 20, total: 1 } });
  expect(weeklyHistoryResponse.safeParse(history(row)).success).toBe(true);
  expect(weeklyHistoryResponse.safeParse(history({ ...row, actorId: "x" })).success).toBe(false);
});
