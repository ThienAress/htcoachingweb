import { expect, it } from "vitest";
import {
  selfAssessmentDraftRequest, selfAssessmentParams, selfAssessmentQuery, selfAssessmentResponse,
} from "../src/index.js";

const screening = {
  hasPainNow: false, painLevel: 0, painLocation: [], warningSigns: [], injuries: "", currentConditions: "", surgeries: "",
  medications: "", doctorRestrictions: "",
};
const tests = {
  upperBodyPush: { variant: "standard", reps: 20 }, lowerBody: { variant: "", reps: null },
  coreEndurance: { variant: "", seconds: null }, cardio: { variant: "", minutes: null, endHeartRate: null },
};
const accepts = (input: unknown) => selfAssessmentDraftRequest.safeParse(input).success;

it("mỗi bước chỉ nhận đúng phần của bước đó", () => {
  expect(accepts({ step: 1, consent: { allowDataStorage: true }, screening })).toBe(true);
  expect(accepts({ step: 3, tests })).toBe(true);
  expect(accepts({ step: 1, consent: { allowDataStorage: false }, screening })).toBe(false);
  expect(accepts({ step: 1, screening })).toBe(false);
  expect(accepts({ step: 3, tests, screening })).toBe(false);
  expect(accepts({ step: 4, tests })).toBe(false);
});

it("chặn cờ an toàn, kết quả và số liệu vô lý gửi từ ngoài", () => {
  const step = { step: 1, consent: { allowDataStorage: true }, screening };
  for (const extra of [{ systemFlags: { testPermission: "full_test" } }, { userId: "a".repeat(24) }, { result: {} }, { status: "completed" }]) {
    expect(accepts({ ...step, ...extra })).toBe(false);
  }
  expect(accepts({ ...step, screening: { ...screening, painLevel: 11 } })).toBe(false);
  expect(accepts({ ...step, screening: { ...screening, warningSigns: ["khac"] } })).toBe(false);
  expect(accepts({ ...step, screening: { ...screening, injuries: "a".repeat(501) } })).toBe(false);
  expect(accepts({ step: 3, tests: { ...tests, upperBodyPush: { variant: "standard", reps: 301 } } })).toBe(false);
});

it("kiểm mã, trang và trạng thái chưa từng làm", () => {
  expect(selfAssessmentParams.safeParse({ id: "x" }).success).toBe(false);
  expect(selfAssessmentQuery.safeParse({ page: "0" }).success).toBe(false);
  expect(selfAssessmentQuery.safeParse({ userId: "x" }).success).toBe(false);
  expect(selfAssessmentResponse.safeParse({ success: true, data: {
    canWrite: true, consented: false, draft: null, latest: null, retestDays: 28, retestAt: null, retestEarly: false,
  } }).success).toBe(true);
});
