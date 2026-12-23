import { beforeAll, beforeEach, expect, it } from "vitest";
import {
  selfAssessmentCompletedResponse, selfAssessmentDraftResponse, selfAssessmentResponse, selfAssessmentsResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import FitnessSelfAssessment from "../../../models/FitnessSelfAssessment.js";
import FitnessSubscription from "../../../models/FitnessSubscription.js";
import Order from "../../../models/Order.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const root = "/self-assessments";
const consent = { allowDataStorage: true };
const screening = {
  hasPainNow: false, painLevel: 0, painLocation: [], warningSigns: [], injuries: "", currentConditions: "", surgeries: "",
  medications: "", doctorRestrictions: "",
};
const profile = {
  age: 30, gender: "male", heightCm: 175, weightKg: 80, waistCm: 92, hipCm: 100, restingHeartRate: 60, sleepHours: 5,
  stressLevel: "high", workActivityLevel: "sedentary",
};
const training = {
  currentlyTraining: true, trainingExperience: "intermediate", trainingDaysPerWeek: 4, sessionDurationMinutes: 60,
  breakDuration: "", primaryGoal: "muscle_gain", equipment: "gym",
};
const tests = {
  upperBodyPush: { variant: "standard", reps: 36 }, lowerBody: { variant: "", reps: null },
  coreEndurance: { variant: "full", seconds: 100 }, cardio: { variant: "standard", minutes: 14, endHeartRate: 130 },
};
const save = (body, send = f.send) => send("put", root + "/me/draft").send(body);
const submit = (id, send = f.send) => send("post", root + "/" + id + "/submit").send({});
const member = (user, active = true) => FitnessSubscription.create({
  userId: user.id, planCode: "fitness_plus_essential", planTitle: "Nền tảng", billingCycle: "month", amount: 99000,
  startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + (active ? 86_400_000 : -30_000)),
  status: active ? "active" : "expired", isActive: active,
});
const fill = async (screen = screening, send = f.send) => {
  await save({ step: 1, consent, screening: screen }, send);
  return data(await save({ step: 2, profile, training }, send), selfAssessmentDraftResponse);
};

beforeAll(() => FitnessSelfAssessment.init());
beforeEach(async () => {
  await Order.deleteMany({ userId: f.user.id });
  await member(f.user);
});

it("chỉ nhận Bearer và từ chối đầu vào sai", async () => {
  for (const [method, url] of [["get", root], ["get", root + "/me"], ["put", root + "/me/draft"], ["post", root + "/" + f.user.id + "/submit"]]) {
    expect((await f.cookie(method, url)).status, url).toBe(401);
  }
  expect((await f.send("get", root + "/me?userId=" + f.trainer.id)).status).toBe(400);
  expect((await submit("x")).body.code).toBe("INVALID_SELF_ASSESSMENT_LINK");
  for (const body of [{}, { step: 1, screening }, { step: 3, tests, systemFlags: { testPermission: "full_test" } }, { step: 3, tests, userId: f.trainer.id }]) {
    expect((await save(body)).status).toBe(400);
  }
  expect(await FitnessSelfAssessment.countDocuments()).toBe(0);
});

it("lưu từng bước, nộp và đọc lại kết quả như trên web", async () => {
  const empty = data(await f.send("get", root + "/me"), selfAssessmentResponse);
  expect(empty).toMatchObject({ canWrite: true, consented: false, draft: null, latest: null, retestDays: 28, retestEarly: false });
  expect(await fill()).toMatchObject({ step: 2, consented: true, testPermission: "full_test", profile, training });
  const draft = data(await save({ step: 3, tests }), selfAssessmentDraftResponse);
  expect(draft.tests).toEqual(tests);
  expect(data(await f.send("get", root + "/me"), selfAssessmentResponse).draft).toEqual(draft);

  const { result, id } = data(await submit(draft.id), selfAssessmentCompletedResponse);
  expect(result.metrics.map(row => row.metric)).toEqual(["upperBodyPush", "coreEndurance", "cardio"]);
  expect(result.metrics[0]).toMatchObject({ exercise: "Push-Up", variant: "standard", value: 36, level: "excellent", vo2max: null });
  expect(result.metrics[2].vo2max).toBe(47.9);
  expect(result.insights.map(row => row.key)).toEqual(["bmi", "waist", "waistHip", "restingHeartRate"]);
  expect(result.plan).toMatchObject({
    phase: "Cấp độ 2, Giai đoạn 2: Sức mạnh bền (Strength Endurance)", daysPerWeek: 4, sets: { min: 2, max: 4 },
    weeklySets: { min: 8, max: 12 }, proteinPerDay: { min: 128, max: 176 },
  });
  expect(result.plan.heartRate.moderate.min).toBeLessThan(result.plan.heartRate.vigorous.min);

  const state = data(await f.send("get", root + "/me"), selfAssessmentResponse);
  expect(state).toMatchObject({ draft: null, consented: true, retestEarly: true, latest: { id } });
  expect(data(await f.send("get", root), selfAssessmentsResponse)).toMatchObject({ total: 1, page: 1, items: [{ id }] });
  expect((await submit(id)).status).toBe(404);
});

it("có dấu hiệu cần đi khám thì khóa bài kiểm tra và trả lời khuyên an toàn", async () => {
  const draft = await fill({ ...screening, warningSigns: ["chest_pain"] });
  expect(draft.testPermission).toBe("hold_test");
  const blocked = await save({ step: 3, tests });
  expect(blocked.status).toBe(422);
  expect(blocked.body.code).toBe("SELF_ASSESSMENT_TEST_BLOCKED");
  const { result } = data(await submit(draft.id), selfAssessmentCompletedResponse);
  expect(result).toMatchObject({ plan: null, level: null, metrics: [] });
  expect(result.cautions.length).toBeGreaterThan(0);
});

it("cần thận trọng thì chỉ nhận biến thể giảm tải, thiếu bài kiểm tra thì chưa nộp được", async () => {
  const draft = await fill({ ...screening, currentConditions: "Đau lưng mạn tính" });
  expect(draft.testPermission).toBe("modified_test");
  expect((await save({ step: 3, tests })).body.code).toBe("SELF_ASSESSMENT_TEST_BLOCKED");
  expect((await submit(draft.id)).body.code).toBe("SELF_ASSESSMENT_INCOMPLETE");
  const light = { ...tests, upperBodyPush: { variant: "wall", reps: 20 }, coreEndurance: { variant: "", seconds: null } };
  expect((await save({ step: 3, tests: light })).status).toBe(200);
  const { result } = data(await submit(draft.id), selfAssessmentCompletedResponse);
  expect(result.plan.phase).toContain("Giai đoạn 1");
  expect(result.metrics[0]).toMatchObject({ level: null, variant: "wall" });
  expect(result.metrics[0].note).not.toBe("");
});

it("không nộp hay đọc được bản của người khác", async () => {
  const draft = await fill();
  await save({ step: 3, tests });
  const { user: other } = await createTestUser({ email: "khach-khac@example.com" });
  await member(other);
  const send = await f.signIn(other);
  expect((await submit(draft.id, send)).body.code).toBe("SELF_ASSESSMENT_DRAFT_NOT_FOUND");
  expect(data(await send("get", root + "/me"), selfAssessmentResponse)).toMatchObject({ draft: null, latest: null });
  expect(data(await send("get", root), selfAssessmentsResponse).total).toBe(0);
  expect((await submit(draft.id, await f.signIn(f.trainer))).status).toBe(403);
  expect((await FitnessSelfAssessment.findById(draft.id).lean()).status).toBe("draft");
});

it("hết gói thì chỉ xem lại, không ghi được", async () => {
  const draft = await fill();
  await save({ step: 3, tests });
  await submit(draft.id);
  await FitnessSubscription.updateMany({}, { status: "expired", isActive: false, endDate: new Date(Date.now() - 1000) });
  const state = data(await f.send("get", root + "/me"), selfAssessmentResponse);
  expect(state.canWrite).toBe(false);
  expect(state.latest.id).toBe(draft.id);
  const refused = await save({ step: 1, consent, screening });
  expect(refused.status).toBe(403);
  expect(refused.body).toMatchObject({ code: "SELF_ASSESSMENT_ENTITLEMENT_REQUIRED", message: expect.stringContaining("HT Fitness+") });
});
