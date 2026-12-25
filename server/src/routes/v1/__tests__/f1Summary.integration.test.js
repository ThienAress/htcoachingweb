import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { f1PhaseReviewsResponse, f1SummaryResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import F1AiReport from "../../../models/F1AiReport.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1PhaseReview from "../../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../../models/F1ResultPrediction.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { getVietnamDateKey } from "../../../utils/dateKey.js";
import { customerFixture } from "./customerFixture.js";
import { customerOf, subscribe } from "./f1CustomerFixture.js";

const f = customerFixture();
const code = response => [response.status, response.body.code];
const read = (response, schema = f1SummaryResponse) => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(200);
  expect(schema.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  return response.body.data;
};
let coach, asOther, mine, root;

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer, F1Intake, F1Assessment, F1AiReport, F1ResultPrediction, F1PhaseReview].map(Model => Model.init()));
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  mine = await customerOf(f.trainer, 1);
  root = "/f1-customers/" + mine.customer.id;
  await F1Intake.updateOne({ _id: mine.intake._id }, { $set: {
    "healthScreening.warningSigns": [], "customerInfo.occupation": "Kế toán", "trainingProfileGoal.targetWeightKg": 62,
    bodyMetrics: { heightCm: 164, weightKg: 70, bmi: 26, bodyFatPercent: 32, waistCm: 84, restingHeartRate: 78 },
  } });
});
const predict = async () => {
  for (const step of [mine.report, mine.prediction]) expect((await coach("post", step).send({ requestId: randomUUID(), regenerate: true })).status).toBe(200);
};

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách", async () => {
  expect((await f.cookie("get", root + "/summary")).status).toBe(401);
  expect(code(await f.send("get", root + "/summary"))).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
  expect(code(await asOther("get", root + "/summary"))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  expect((await coach("get", "/f1-customers/x/summary")).status).toBe(400);
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  expect(code(await coach("get", root + "/summary"))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
});

it("chưa có dự đoán thì chỉ có hồ sơ khảo sát và đánh giá thể chất", async () => {
  const data = read(await coach("get", root + "/summary"));
  expect(data.customer).toEqual({ code: "F1-0001", name: "Trần Bảo Anh", age: 30, gender: "female", occupation: "Kế toán" });
  expect(data.stages).toHaveLength(1);
  expect(data.stages[0]).toMatchObject({
    order: 1, plan: null, designed: false, result: null,
    body: { heightCm: 164, weightKg: 70, bmi: 26, bodyFatPercent: 32, waistCm: 84, hipCm: null, restingHeartRate: 78 },
    profile: { healthScreening: { injuries: "Trật vai cũ" }, lifestyleNutrition: { sleepHours: 5 }, trainingProfileGoal: { primaryGoal: "fat_loss" } },
  });
  expect(data.assessment).toMatchObject({ level: "below_average", metrics: { upperBodyPush: { score: 4.5, tests: [{ name: "Wall Push-Up" }] } } });

  await Promise.all([F1Intake.deleteMany({}), F1Assessment.deleteMany({})]);
  const empty = read(await coach("get", root + "/summary"));
  expect(empty).toMatchObject({ customer: { name: "Trần Bảo Anh", occupation: "" }, assessment: null, stages: [{ profile: null, body: { weightKg: null } }] });
});

it("giai đoạn kế tiếp chỉ hiện sau khi xác nhận mục tiêu, kèm số đo và hồ sơ mới", async () => {
  await predict();
  const [first] = read(await coach("get", root + "/summary")).stages;
  expect(first).toMatchObject({ plan: { order: 1, phase: "phase_1" }, designed: false, result: null });

  const reviewing = async (method, tail = "", body) => read(await coach(method, root + "/phase-reviews" + tail).send(body), f1PhaseReviewsResponse);
  const { next } = await reviewing("get");
  const { goals } = await reviewing("put", "/1", {
    revision: null, measuredOn: getVietnamDateKey(), actual: { weightKg: 67.5, waistCm: 80, hipCm: null, bodyFatPercent: 30, restingHeartRate: 72 },
    adherence: { planned: 16, completed: 15, nutrition: "good", sleep: "fair" }, checks: next.checks.map(({ text }) => ({ text, status: "met" })),
    retests: next.retests.map(({ metric, name }) => ({ metric, name, sets: 3, value: 12, level: null })),
    squat: next.squat.map(({ view, key, label }) => ({ view, key, label: label || "Gối chụm vào trong", status: "resolved" })),
    safety: { newPain: false, newInjury: false, warningSigns: false, note: "" },
  });
  const reviewed = read(await coach("get", root + "/summary"));
  expect(reviewed.stages).toHaveLength(1);
  expect(reviewed.stages[0].result).toMatchObject({ order: 1, measuredOn: getVietnamDateKey(), score: expect.any(Number) });
  expect(reviewed.stages[0].result).not.toHaveProperty("next");

  const { order: _order, confirmed: _confirmed, ...rest } = goals;
  await reviewing("put", "/1/goals", { ...rest, trainingProfileGoal: { ...rest.trainingProfileGoal, targetWeightKg: 60 } });
  const { stages } = read(await coach("get", root + "/summary"));
  expect(stages.map(({ order }) => order)).toEqual([1, 2]);
  expect(stages[1]).toMatchObject({
    plan: { order: 2 }, result: null, body: { heightCm: 164, weightKg: 67.5, waistCm: 80, bodyFatPercent: 30 },
    profile: { trainingProfileGoal: { targetWeightKg: 60, trainingExperience: "beginner" } },
  });
  expect(stages[0].profile.trainingProfileGoal.targetWeightKg).toBe(62);
  expect(JSON.stringify(stages)).not.toContain(" · ");
});
