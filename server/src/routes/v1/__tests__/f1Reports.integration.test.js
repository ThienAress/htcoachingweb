import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { f1ReportResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { customerFixture } from "./customerFixture.js";
import { customerOf, subscribe } from "./f1CustomerFixture.js";

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = response => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(f1ReportResponse.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  // Không để lộ mã kỹ thuật trong câu chữ hiển thị.
  const { report } = response.body.data;
  if (report) {
    const { headline, conclusion, reasons, plan, cautions, highlights, priorities, review, evidence } = report;
    expect(JSON.stringify([headline, conclusion, reasons, plan, cautions, highlights, priorities, Object.values(review), evidence])).not.toMatch(/[a-z]_[a-z]| · /);
  }
  return response.body.data;
};
const again = (part = {}) => ({ requestId: randomUUID(), regenerate: false, ...part });
let coach, asOther, other, mine;

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer.init(), F1Intake.init(), F1Assessment.init(), F1AiReport.init()]);
  other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
});

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả đọc và tạo", async () => {
  for (const [method, body] of [["get"], ["post", again()]]) {
    expect((await f.cookie(method, mine.report).send(body)).status).toBe(401);
    expect(code(await f.send(method, mine.report).send(body))).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await asOther(method, mine.report).send(body))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const [method, body] of [["get"], ["post", again()]]) {
    expect(code(await coach(method, mine.report).send(body))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  }
  expect(await F1AiReport.countDocuments()).toBe(0);
});

it("tạo phân tích bằng tiếng Việt, bấm lại không tạo thêm bản, có nhật ký", async () => {
  expect(read(await coach("get", mine.report))).toEqual({ consented: true, report: null });
  const body = again();
  const { report } = read(await coach("post", mine.report).send(body));
  expect(report).toMatchObject({ outdated: false, readiness: "caution", pain: "none", goal: "fat_loss", level: "below_average", chart: { strength: expect.any(Number) } });
  expect(report.highlights).toEqual(expect.arrayContaining(["Có tiền sử chấn thương", "Gối chụm vào trong", "Ngủ chưa đủ"]));
  expect(report.review.health[0]).toContain("đau ngực, tê lan");
  expect(report.evidence[0]).toMatchObject({ entries: [{ name: "Wall Push-Up", score: 4.5 }] });
  expect(report.reasons.length).toBeGreaterThan(0);
  expect(read(await coach("post", mine.report).send(body)).report.id).toBe(report.id);
  expect(read(await coach("post", mine.report).send(again())).report.id).toBe(report.id);
  expect(read(await coach("get", mine.report)).report).toEqual(report);
  expect(await F1Customer.findById(mine.customer.id)).toMatchObject({ status: "ai_report_generated", lastAiReportId: expect.anything() });
  expect(await AuditLog.countDocuments({ action: "generate_f1_ai_report", actorId: f.trainer.id })).toBe(1);

  await F1Assessment.updateOne({ _id: mine.assessment._id }, { $set: { overallPhysicalLevel: "average" } });
  expect(read(await coach("get", mine.report)).report.outdated).toBe(true);
  const next = read(await coach("post", mine.report).send(again({ regenerate: true }))).report;
  expect(next).toMatchObject({ outdated: false, level: "average" });
  expect(next.id).not.toBe(report.id);
});

it("mã yêu cầu của khách khác không trả nhầm phân tích", async () => {
  const theirs = await customerOf(other, 2);
  const body = again();
  read(await asOther("post", theirs.report).send(body));
  expect(code(await coach("post", mine.report).send(body))).toEqual([409, "REQUEST_ID_REUSED"]);
  expect(read(await coach("get", mine.report)).report).toBeNull();
});

it("thiếu khảo sát, thiếu đánh giá hoặc khách chưa đồng ý thì không phân tích", async () => {
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: { "consent.allowAiAnalysis": false } });
  expect(read(await coach("get", mine.report)).consented).toBe(false);
  expect(code(await coach("post", mine.report).send(again()))).toEqual([403, "F1_ANALYSIS_CONSENT_REQUIRED"]);
  await F1Assessment.deleteMany({});
  expect(code(await coach("post", mine.report).send(again()))).toEqual([400, "F1_ASSESSMENT_REQUIRED"]);
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: { isDraft: true } });
  expect(code(await coach("post", mine.report).send(again()))).toEqual([400, "F1_INTAKE_REQUIRED"]);
  for (const bad of [{}, again({ requestId: "x" }), again({ customerId: mine.customer.id })]) {
    expect((await coach("post", mine.report).send(bad)).status).toBe(400);
  }
  expect(await F1AiReport.countDocuments()).toBe(0);
});

it("phân tích lại không kéo lùi khách đã vào lộ trình, bản cũ thiếu tóm tắt vẫn đọc được", async () => {
  await F1Customer.updateOne({ _id: mine.customer._id }, { $set: { status: "program_started" } });
  read(await coach("post", mine.report).send(again()));
  expect(await F1Customer.findById(mine.customer.id)).toMatchObject({ status: "program_started" });
  await F1AiReport.deleteMany({});
  await F1AiReport.collection.insertOne({
    customerId: mine.customer._id, intakeId: mine.intake._id, assessmentId: mine.assessment._id, createdAt: new Date(), updatedAt: new Date(),
    findings: { riskFlags: ["ma_la"], testedExercises: ["Đẩy thân trên: Wall Push-Up"] }, recommendations: { recommendedStartPhase: "phase_2" },
  });
  expect(read(await coach("get", mine.report)).report).toMatchObject({
    phase: "phase_2", goal: null, level: null, headline: "", highlights: [], chart: { posture: null },
    evidence: [{ entries: [{ name: "Đẩy thân trên: Wall Push-Up" }] }],
  });
});

it("mỗi HLV tạo tối đa 20 lần mỗi giờ như trên web, HLV khác và việc xem không bị chặn", async () => {
  const body = again();
  for (let turn = 0; turn < 20; turn += 1) expect((await coach("post", mine.report).send(body)).status).toBe(200);
  const stopped = await coach("post", mine.report).send(body);
  expect(code(stopped)).toEqual([429, "RATE_LIMITED"]);
  expect(stopped.body.message).toBe("Bạn đã tạo hoặc tính lại kế hoạch F1 nhiều lần. Vui lòng thử lại sau một giờ.");
  expect(code(await coach("delete", mine.report.replace(/report$/, "phase-reviews/2")))).toEqual([429, "RATE_LIMITED"]);
  expect((await coach("get", mine.report)).status).toBe(200);
  expect(code(await asOther("post", mine.report).send(body))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
});
