import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { f1PredictionResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1Media from "../../../models/F1Media.js";
import F1PhaseReview from "../../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../../models/F1ResultPrediction.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { customerFixture } from "./customerFixture.js";
import { customerOf, subscribe } from "./f1CustomerFixture.js";

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = response => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(f1PredictionResponse.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  // Không để lộ mã kỹ thuật trong câu chữ hiển thị.
  for (const { objective, reason, focus, changes, exit, summary } of response.body.data.prediction?.stages ?? []) {
    expect(JSON.stringify([objective, reason, focus, changes, exit, summary])).not.toMatch(/[a-z]_[a-z]| · /);
  }
  return response.body.data;
};
const again = (part = {}) => ({ requestId: randomUUID(), regenerate: false, ...part });
let coach, asOther, other, mine;
/** Khách mẫu có dấu hiệu cảnh báo nên hệ thống chưa cho dự đoán. Các bài test cần dự đoán được thì bỏ dấu hiệu đó. */
const healthy = customer => F1Intake.updateOne({ _id: customer.intake._id }, { $set: { "healthScreening.warningSigns": [], "healthScreening.injuries": "" } });
const analyse = async (send = coach, customer = mine) => expect((await send("post", customer.report).send(again({ regenerate: true }))).status).toBe(200);

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer, F1Intake, F1Assessment, F1AiReport, F1ResultPrediction, F1PhaseReview, F1Media].map(Model => Model.init()));
  other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
  await healthy(mine);
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: {
    bodyMetrics: { weightKg: 70, bodyFatPercent: 32, bmi: 26, waistCm: 84, restingHeartRate: 78 },
    "trainingProfileGoal.targetWeightKg": 62, "trainingProfileGoal.targetTimeframe": "3 tháng", "trainingProfileGoal.trainingDaysPerWeek": 4,
  } });
});

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả đọc và tạo", async () => {
  await analyse();
  for (const [method, body] of [["get"], ["post", again()]]) {
    expect((await f.cookie(method, mine.prediction).send(body)).status).toBe(401);
    expect(code(await f.send(method, mine.prediction).send(body))).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await asOther(method, mine.prediction).send(body))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const [method, body] of [["get"], ["post", again()]]) {
    expect(code(await coach(method, mine.prediction).send(body))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  }
  expect(await F1ResultPrediction.countDocuments()).toBe(0);
});

it("tạo lộ trình từ dữ liệu của khách, bấm lại không tạo thêm bản, có nhật ký", async () => {
  await analyse();
  expect(read(await coach("get", mine.prediction))).toEqual({ blocker: null, reportOutdated: false, prediction: null });
  const photo = await F1Media.create({
    customerId: mine.customer._id, intakeId: mine.intake._id, uploadedBy: f.trainer._id, type: "before_front", status: "ready", url: "",
  });
  const body = again();
  const { prediction } = read(await coach("post", mine.prediction).send(body));
  expect(prediction).toMatchObject({
    outdated: false, designed: false, locked: false, laterStages: 0, goal: "fat_loss", weightKg: 70, bodyFatPercent: 32, level: "below_average",
    target: { weightKg: 62, timeframe: "3 tháng", percent: expect.any(Number), onTime: expect.any(Boolean) },
  });
  const [first] = prediction.stages;
  expect(first).toMatchObject({ order: 1, schedule: null, reason: expect.stringMatching(/./), exit: expect.arrayContaining([expect.any(String)]) });
  const weight = first.metrics.find(({ key }) => key === "weightKg");
  expect(weight.now).toBe(70);
  expect(weight.expected).toBeLessThan(70);
  expect(weight.change).toBeCloseTo(weight.expected - 70, 5);
  expect(weight.range.min).toBeLessThanOrEqual(weight.range.max);
  // Khách chưa đo vòng hông thì không có dòng vòng hông.
  expect(first.metrics.map(({ key }) => key)).not.toContain("hipCm");
  expect(read(await coach("post", mine.prediction).send(body)).prediction.id).toBe(prediction.id);
  expect(read(await coach("post", mine.prediction).send(again())).prediction.id).toBe(prediction.id);
  expect(read(await coach("get", mine.prediction)).prediction).toEqual(prediction);
  expect(await F1ResultPrediction.findById(prediction.id).lean()).toMatchObject({
    planSource: "system", beforeImages: { frontMediaId: photo._id, sideMediaId: null }, sourceSummary: { hasBeforeFront: true, hasBeforeSide: false },
  });
  expect(String((await F1Customer.findById(mine.customer.id)).lastResultPredictionId)).toBe(prediction.id);
  expect(await AuditLog.countDocuments({ action: "generate_f1_prediction", actorId: f.trainer.id })).toBe(1);
  expect((await coach("get", "/f1-customers/" + mine.customer.id)).body.data.stage).toBe("done");
});

it("dữ liệu đổi thì báo lỗi thời, tạo lại ra bản mới", async () => {
  await analyse();
  const { id } = read(await coach("post", mine.prediction).send(again())).prediction;
  await F1Assessment.updateOne({ _id: mine.assessment._id }, { $set: { overallPhysicalLevel: "good" } });
  expect(read(await coach("get", mine.prediction))).toMatchObject({ reportOutdated: true, prediction: { id, outdated: true } });
  await analyse();
  expect(read(await coach("get", mine.prediction))).toMatchObject({ reportOutdated: false, prediction: { id, outdated: true } });
  const next = read(await coach("post", mine.prediction).send(again({ regenerate: true }))).prediction;
  expect(next).toMatchObject({ outdated: false, level: "good" });
  expect(next.id).not.toBe(id);
});

it("chưa đủ điều kiện thì nói rõ bước còn thiếu và không tạo", async () => {
  const blocked = async (blocker, status, name) => {
    expect(read(await coach("get", mine.prediction)).blocker).toBe(blocker);
    expect(code(await coach("post", mine.prediction).send(again()))).toEqual([status, name]);
  };
  await blocked("report", 400, "F1_REPORT_REQUIRED");
  await analyse();
  await F1AiReport.updateMany({}, { $set: { "recommendations.recommendedStartPhase": "pending_review" } });
  await blocked("review", 409, "F1_REPORT_NEEDS_REVIEW");
  await F1Assessment.deleteMany({});
  await blocked("assessment", 400, "F1_ASSESSMENT_REQUIRED");
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: { "consent.allowAiAnalysis": false } });
  await blocked("consent", 403, "F1_ANALYSIS_CONSENT_REQUIRED");
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: { isDraft: true } });
  await blocked("intake", 400, "F1_INTAKE_REQUIRED");
  for (const bad of [{}, again({ requestId: "x" }), again({ customStage: {} })]) expect((await coach("post", mine.prediction).send(bad)).status).toBe(400);
  expect(await F1ResultPrediction.countDocuments()).toBe(0);
});

it("mã yêu cầu của khách khác không trả nhầm lộ trình", async () => {
  const theirs = await customerOf(other, 2);
  await healthy(theirs);
  await Promise.all([analyse(), analyse(asOther, theirs)]);
  const body = again();
  read(await asOther("post", theirs.prediction).send(body));
  expect(code(await coach("post", mine.prediction).send(body))).toEqual([409, "REQUEST_ID_REUSED"]);
  expect(read(await coach("get", mine.prediction)).prediction).toBeNull();
});

it("đã đánh giá giai đoạn, đã đổi cách dựng hoặc HLV tự thiết kế thì không tạo lại trên app", async () => {
  await analyse();
  const { id } = read(await coach("post", mine.prediction).send(again())).prediction;
  const locked = async part => {
    expect(read(await coach("get", mine.prediction)).prediction).toMatchObject({ id, locked: true, ...part });
    expect(code(await coach("post", mine.prediction).send(again({ regenerate: true })))).toEqual([409, "F1_PREDICTION_LOCKED"]);
  };
  await F1PhaseReview.collection.insertOne({ customerId: mine.customer._id, predictionId: (await F1ResultPrediction.findById(id))._id, stageOrder: 1, profileConfirmedAt: new Date() });
  await locked({ laterStages: 1 });
  await F1PhaseReview.deleteMany({});
  await F1Customer.updateOne({ _id: mine.customer._id }, { $set: { planModeLockedAt: new Date(), planModeSwitchTo: "trainer", planModeSwitchedAtStage: 2 } });
  await locked({ laterStages: 0 });
  await F1Customer.updateOne({ _id: mine.customer._id }, { $unset: { planModeLockedAt: 1 } });
  await F1ResultPrediction.updateOne({ _id: id }, { $set: {
    planSource: "trainer", "phaseRoadmap.0.keyFocus": ["cardio", "Giữ gối thẳng"],
    "phaseRoadmap.0.weeklySchedule": { sessionsPerWeek: 3, sessionMinutes: 60, split: "custom", customSplitName: "Thân trên và thân dưới", days: [true, false, true, false, true, false, false], note: "" },
  } });
  await locked({ designed: true });
  const [stage] = read(await coach("get", mine.prediction)).prediction.stages;
  expect(stage).toMatchObject({ focus: ["cardio", "Giữ gối thẳng"], schedule: { sessions: 3, minutes: 60, method: "Thân trên và thân dưới" } });
});
