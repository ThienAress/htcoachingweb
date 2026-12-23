import { expect, it } from "vitest";
import {
  coachAssessmentPublishRequest, coachAssessmentReadResponse, coachAssessmentResponse, coachAssessmentSaveRequest,
} from "../src/index.js";

const requestId = "2f1c9a53-4f0e-4a57-9d0e-5f6f3f0a7b11";
const empty = { leanKg: null, fatKg: null, leanReferencePercent: null, fatReferencePercent: null };
const segments = { leftArm: empty, rightArm: empty, trunk: { ...empty, leanKg: 21.4 }, leftLeg: empty, rightLeg: empty };
const draft = { measuredDateKey: "2026-12-20", deviceLabel: " InBody 270 ", referenceBasis: "unspecified", note: "", segments };

it("bản nháp nhận số đo thiếu, từ chối số âm, chữ, vùng lạ và trường của máy chủ", () => {
  const input = { requestId, expectedRevision: 0, reason: "", draft };
  expect(coachAssessmentSaveRequest.parse(input).draft.deviceLabel).toBe("InBody 270");
  expect(coachAssessmentSaveRequest.safeParse({ ...input, draft: { ...draft, measuredDateKey: null } }).success).toBe(true);
  for (const change of [
    { measuredDateKey: "" }, { measuredDateKey: "2026-02-30" }, { deviceLabel: "x".repeat(121) }, { note: "x".repeat(2001) },
    { referenceBasis: " " }, { segments: { ...segments, trunk: { ...empty, leanKg: -1 } } }, { publishedAt: "2026-12-20" },
    { segments: { ...segments, trunk: { ...empty, leanKg: "21" } } }, { segments: { ...segments, head: empty } },
    { segments: { trunk: empty } },
  ]) expect(coachAssessmentSaveRequest.safeParse({ ...input, draft: { ...draft, ...change } }).success).toBe(false);
  for (const change of [{ expectedRevision: -1 }, { reason: "x".repeat(501) }, { requestId: "1" }, { clientId: "a".repeat(24) }]) {
    expect(coachAssessmentSaveRequest.safeParse({ ...input, ...change }).success).toBe(false);
  }
});

it("gửi cho khách phải nói rõ có chấp nhận thiếu số đo hay không", () => {
  const input = { requestId, expectedRevision: 1, confirmPartial: false };
  expect(coachAssessmentPublishRequest.safeParse(input).success).toBe(true);
  expect(coachAssessmentPublishRequest.safeParse({ requestId, expectedRevision: 1 }).success).toBe(false);
  expect(coachAssessmentPublishRequest.safeParse({ ...input, draft }).success).toBe(false);
});

it("kết quả đọc kèm danh sách kỳ và không lộ mã khách, người sửa hay lý do", () => {
  const week = { weekStartDateKey: "2026-12-21", revision: 0, draft: null, published: null };
  const periods = [{ index: 4, startDateKey: "2026-12-21", rangeStartDateKey: "2026-12-21", endDateKey: "2026-12-27" }];
  expect(coachAssessmentResponse.safeParse({ success: true, data: week }).success).toBe(true);
  expect(coachAssessmentReadResponse.safeParse({ success: true, data: { ...week, today: "2026-12-23", periods } }).success).toBe(true);
  for (const extra of [{ clientId: "a".repeat(24) }, { draftReason: "Nhầm" }, { id: "a".repeat(24) }]) {
    expect(coachAssessmentResponse.safeParse({ success: true, data: { ...week, ...extra } }).success).toBe(false);
  }
});
