import { expect, it } from "vitest";
import { coachPlanAssessmentRequest, coachPlanEditRequest, coachPlanRequest } from "../src/index.js";

const updatedAt = "2026-12-23T08:00:00.000Z";
const exercise = { name: " Goblet Squat ", sets: "4", reps: "10-12", tempo: "2-0-2", duration: "", coachingTips: "" };
const plan = {
  clientRequestId: "2f1c9a53-4f0e-4a57-9d0e-5f6f3f0a7b11", clientId: "a".repeat(24), title: " Chân ", dateKey: "2026-12-25",
  trainerNote: "", status: "draft", sections: [{ name: "WARM UP", icon: "🔥", exercises: [exercise] }],
};

it("giáo án cần khách, tên, ngày, ít nhất một phần và không nhận người phụ trách khác", () => {
  const parsed = coachPlanRequest.parse(plan);
  expect([parsed.title, parsed.sections[0]!.exercises[0]!.name]).toEqual(["Chân", "Goblet Squat"]);
  for (const change of [
    { title: "  " }, { title: "x".repeat(201) }, { dateKey: "25/12/2026" }, { clientId: "abc" }, { sections: [] },
    { trainerNote: "x".repeat(501) }, { status: "completed" }, { trainerId: "b".repeat(24) }, { clientName: "An" },
    { sections: [{ name: "WARM UP", icon: "", exercises: [{ ...exercise, name: " " }] }] },
    { sections: [{ name: "WARM UP", icon: "", exercises: [{ ...exercise, setsAssessment: "pass" }] }] },
  ]) expect(coachPlanRequest.safeParse({ ...plan, ...change }).success).toBe(false);
  const { clientRequestId, ...content } = plan;
  expect(coachPlanEditRequest.safeParse(content).success).toBe(false);
  expect(coachPlanEditRequest.safeParse({ ...content, updatedAt }).success).toBe(true);
});

it("giáo án trống lưu nháp được nhưng không gửi được cho khách", () => {
  const empty = { ...plan, sections: [{ name: "WARM UP", icon: "", exercises: [] }] };
  expect(coachPlanRequest.safeParse(empty).success).toBe(true);
  expect(coachPlanRequest.safeParse({ ...empty, status: "published" }).success).toBe(false);
  expect(coachPlanRequest.safeParse({ ...plan, status: "published" }).success).toBe(true);
});

it("bài không đạt phải có lý do khi hoàn thành, còn lưu tạm thì chưa cần", () => {
  const result = { setsAssessment: "pass", repsAssessment: "fail", tempoAssessment: "", maxWeight: "50", failReason: "" };
  const input = { updatedAt, status: "published", overallAssessment: "ĐẠT YÊU CẦU", results: [result] };
  expect(coachPlanAssessmentRequest.safeParse(input).success).toBe(true);
  expect(coachPlanAssessmentRequest.safeParse({ ...input, status: "completed" }).success).toBe(false);
  const done = { ...input, status: "completed", results: [{ ...result, failReason: "Mỏi tay" }] };
  expect(coachPlanAssessmentRequest.safeParse(done).success).toBe(true);
  expect(coachPlanAssessmentRequest.safeParse({ ...done, status: "draft" }).success).toBe(false);
});
