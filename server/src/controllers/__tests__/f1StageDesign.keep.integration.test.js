import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  withAuth,
} from "../../__tests__/setup.js";
import f1CustomerRoutes from "../../routes/f1Customer.routes.js";
import { errorHandler } from "../../middlewares/errorHandler.js";
import F1AiReport from "../../models/F1AiReport.js";
import F1Assessment from "../../models/F1Assessment.js";
import F1Customer from "../../models/F1Customer.js";
import F1Intake from "../../models/F1Intake.js";
import F1PhaseReview from "../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../models/F1ResultPrediction.js";
import TrainerSubscription from "../../models/TrainerSubscription.js";
import { PHASE_META } from "../f1Customer/resultPrediction.helpers.js";

let app;
let trainers = 0;

// Mỗi HLV gọi từ một địa chỉ riêng để giới hạn số lần tạo dự đoán của test này không chạm test khác.
const createTrainer = async (email) => {
  const actor = { ...await createTestUser({ email, role: "trainer" }), address: `198.51.100.${(trainers += 1)}` };
  await TrainerSubscription.create({
    userId: actor.user._id,
    planTitle: "Chuyên nghiệp",
    planCode: "professional",
    billingCycle: "month",
    source: "admin_grant",
    amount: 0,
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
    status: "active",
    isActive: true,
  });
  return actor;
};

const createCustomer = async (trainerId, suffix) => {
  const customer = await F1Customer.create({
    code: `F1-SD-${suffix}`,
    fullName: "Khach Hang F1",
    age: 30,
    gender: "female",
    phone: "0912345678",
    email: `f1-sd-${suffix}@example.com`,
    assignedTrainerId: trainerId,
    createdBy: trainerId,
  });
  const intake = await F1Intake.create({
    customerId: customer._id,
    isDraft: false,
    isLatest: true,
    draftStep: 6,
    createdBy: trainerId,
    updatedBy: trainerId,
    consent: { allowDataStorage: true, allowAiAnalysis: true, version: "2026-07" },
    bodyMetrics: { heightCm: 170, weightKg: 70, waistCm: 90, hipCm: 90, bodyFatPercent: 35, restingHeartRate: 69 },
    trainingProfileGoal: { primaryGoal: "fat_loss", trainingDaysPerWeek: 3, currentlyTraining: true },
  });
  const assessment = await F1Assessment.create({
    customerId: customer._id,
    intakeId: intake._id,
    createdBy: trainerId,
    overallPhysicalLevel: "average",
  });
  await F1AiReport.create({
    customerId: customer._id,
    intakeId: intake._id,
    assessmentId: assessment._id,
    recommendations: { recommendedStartPhase: "phase_1", trainingFocus: ["energy_expenditure"] },
  });
  return customer;
};

const design = (overrides = {}) => ({
  phaseKey: "phase_2",
  durationWeeks: 10,
  objective: "Tăng sức mạnh bền, giữ form",
  entryReason: "Khách thích nghi nhanh",
  keyFocus: ["Tăng sức mạnh thân dưới"],
  expectedChanges: ["Vòng eo gọn hơn"],
  exitCriteria: ["Giữ form khi tập tạ vừa"],
  weeklySchedule: {
    sessionMinutes: 60,
    split: "upper_lower",
    days: [true, false, true, false, true, true, false],
    note: "",
  },
  overrides: { weightKg: 66 },
  ...overrides,
});

const post = (actor, path, body) =>
  withAuth(request(app).post(path), actor.accessToken).set("X-Forwarded-For", actor.address).send(body);

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.set("trust proxy", 1);
  app.use("/api/f1-customers", f1CustomerRoutes);
  app.use(errorHandler);
  await Promise.all([F1ResultPrediction.init(), F1PhaseReview.init()]);
});
afterEach(clearCollections);
afterAll(teardownTestDB);

describe("editing a review after the trainer designed the next stage", () => {
  const reviewBody = {
    measuredAt: new Date().toISOString(),
    actual: { weightKg: 67, waistCm: 86 },
    adherence: { plannedSessions: 40, completedSessions: 36, nutrition: "good", sleep: "good" },
    recommendationChecks: [],
    retests: [],
    ohsa: {},
    safety: {},
  };
  const profileBody = {
    healthScreening: {},
    lifestyleNutrition: {},
    trainingProfileGoal: { currentlyTraining: true, trainingDaysPerWeek: 4, sessionDurationMinutes: 60, primaryGoal: "fat_loss" },
  };

  const designStageTwo = async (suffix, overrides = {}, goal = {}) => {
    const trainer = await createTrainer(`f1-sd-${suffix}@example.com`);
    const customer = await createCustomer(trainer.user._id, suffix);
    const base = `/api/f1-customers/${customer._id}`;
    const put = (path, body) => withAuth(request(app).put(`${base}/phase-reviews/1${path}`), trainer.accessToken).set("X-Forwarded-For", trainer.address).send(body);
    await post(trainer, `${base}/result-predictions/generate`, { requestId: randomUUID(), customStage: design() });
    await put("", reviewBody);
    await put("/profile", { ...profileBody, trainingProfileGoal: { ...profileBody.trainingProfileGoal, ...goal } });
    const customStage = design({ phaseKey: "phase_3", durationWeeks: 8, overrides: { waistCm: 82 }, ...overrides });
    const saved = await put("/design", { customStage });
    expect(saved.status).toBe(200);
    return { trainer, customer, put, designed: saved.body.data.reviews[0] };
  };
  const chosen = ({ nextPhasePlan: plan }) => Object.fromEntries(
    ["phaseKey", "phaseTitle", "durationWeeks", "objective", "entryReason", "keyFocus", "expectedChanges", "exitCriteria", "weeklySchedule", "designedBy"]
      .map((key) => [key, plan[key]]),
  );

  it("keeps the trainer design when the results of the reviewed stage are corrected", async () => {
    const { put, designed } = await designStageTwo("KEEPRESULT");

    const edited = await put("", { ...reviewBody, actual: { weightKg: 68, waistCm: 87 } });
    expect(edited.status).toBe(200);
    expect(edited.body.message).toBe("Đã lưu đánh giá cuối giai đoạn 1. Giai đoạn 2 vẫn theo thiết kế của HLV, bạn xem lại nếu cần đổi.");
    const [review] = edited.body.data.reviews;
    expect(review.actual.weightKg).toBe(68);
    expect(review.nextPlanSource).toBe("trainer");
    expect(chosen(review)).toEqual(chosen(designed));
    expect(review.nextPhasePlan.designedBy).toBeTruthy();
    // Phần dự đoán tính lại từ số đo mới, chỉ số HLV tự đặt thì giữ.
    expect(review.nextOutcome.baseline).toMatchObject({ weightKg: 68, waistCm: 87 });
    expect(review.nextOutcome.checkpoint).toMatchObject({ durationWeeks: 8, overrides: { waistCm: 82 }, projected: { waistCm: 82 }, deltaFromBaseline: { waistCm: -5 } });
    expect(review.profileConfirmed).toBe(true);
  });

  it("keeps the trainer design when the goals of the designed stage are updated", async () => {
    const { put, designed } = await designStageTwo("KEEPGOAL");

    const edited = await put("/profile", {
      ...profileBody,
      trainingProfileGoal: { ...profileBody.trainingProfileGoal, trainingDaysPerWeek: 2, targetWeightKg: 60 },
    });
    expect(edited.status).toBe(200);
    expect(edited.body.message).toBe("Đã lưu mục tiêu. Giai đoạn 2 vẫn theo thiết kế của HLV, bạn xem lại nếu cần đổi.");
    const [review] = edited.body.data.reviews;
    expect(review.profile.trainingProfileGoal.targetWeightKg).toBe(60);
    expect(review.nextPlanSource).toBe("trainer");
    expect(chosen(review)).toEqual(chosen(designed));
    expect(review.nextOutcome.checkpoint.projected.waistCm).toBe(82);
  });

  it("rewrites only the sentences the trainer left blank when the results change", async () => {
    const { put, designed } = await designStageTwo("KEEPBLANK", { entryReason: "" });
    const total = ({ evaluation }) => `${String(evaluation.total).replace(".", ",")}%`;
    expect(designed.nextPhasePlan.entryReason).toContain(total(designed));

    const edited = await put("", { ...reviewBody, adherence: { ...reviewBody.adherence, completedSessions: 10 } });
    const [review] = edited.body.data.reviews;
    expect(total(review)).not.toBe(total(designed));
    expect(review.nextPhasePlan.entryReason).toContain(total(review));
    expect(review.nextPhasePlan).toMatchObject({ objective: "Tăng sức mạnh bền, giữ form", phaseTitle: PHASE_META.phase_3.phaseTitle });
  });

  it("labels a plan that was already overwritten before this fix as built by the system", async () => {
    const { put, customer } = await designStageTwo("KEEPOLD");
    await F1PhaseReview.updateOne({ customerId: customer._id }, { $unset: { "nextPhasePlan.weeklySchedule": 1, "nextPhasePlan.designedBy": 1 } });

    const edited = await put("", reviewBody);
    expect(edited.status).toBe(200);
    expect(edited.body.message).toBe("Đã lưu đánh giá cuối giai đoạn 1.");
    expect(edited.body.data.reviews[0].nextPlanSource).toBe("system");
  });

  it("đã có kết quả đánh giá thì không tạo lại giai đoạn 1", async()=>{
    const { trainer, customer }=await designStageTwo("KEEPCHAIN");
    const root="/api/f1-customers/"+customer._id;
    const get=()=>withAuth(request(app).get(root+"/phase-reviews"),trainer.accessToken);
    const before=await get();
    expect(before.status).toBe(200);
    expect(before.body.data.reviews).toHaveLength(1);
    const replacement=await post(trainer,root+"/result-predictions/generate",
      {requestId:randomUUID(),regenerate:true,customStage:design({durationWeeks:12})});
    const after=await get();
    expect(after.status).toBe(200);
    expect(replacement.status).toBe(409);
    expect(after.body.data.reviews).toHaveLength(1);
  });

  it("tóm tắt mục tiêu giai đoạn 2 khớp con số HLV đã chỉnh", async () => {
    const { put, designed } = await designStageTwo("GOAL", { overrides: { weightKg: 60 } }, { targetWeightKg: 60 });
    const fixed = await put("", { ...reviewBody, actual: { weightKg: 68, waistCm: 87 } });
    expect(fixed.status).toBe(200);
    for (const {nextOutcome} of [designed, fixed.body.data.reviews[0]]) {
      const {baseline,checkpoint,goalProgress} = nextOutcome;
      const row = {start:baseline.weightKg, target:goalProgress.targetWeightKg,
        displayed:checkpoint.projected.weightKg, computed:goalProgress.projectedWeightKg,
        achieved:goalProgress.achievedPercent};
      expect(row.displayed).toBe(60);
      expect(row.target).toBe(60);
      expect(row.computed).toBe(row.displayed);
      expect(row.achieved).toBe(100);
    }
  });

  it("phân tích lại không kéo lùi khách đã vào lộ trình", async () => {
    const trainer = await createTrainer("f1-rep-review@example.com");
    const customer = await createCustomer(trainer.user._id, "REP");
    await F1Customer.updateOne({ _id:customer._id }, { $set:{status:"program_started"} });
    const response = await post(trainer, "/api/f1-customers/" + customer._id + "/ai-reports/generate",
      {requestId: randomUUID(),regenerate:true});
    expect(response.status).toBe(201);
    const stored = await F1Customer.findById(customer._id);
    expect(stored.status).toBe("program_started");
  });
});

describe("reused request id", () => {
  it("never returns another customer's prediction for a reused request id", async () => {
    const trainer = await createTrainer("f1-sd-replay@example.com");
    const [first, second] = [await createCustomer(trainer.user._id, "REPLAY1"), await createCustomer(trainer.user._id, "REPLAY2")];
    const requestId = randomUUID();
    const generate = (customer) => post(trainer, `/api/f1-customers/${customer._id}/result-predictions/generate`, { requestId });
    expect((await generate(first)).status).toBe(201);

    const reused = await generate(second);
    expect(reused.status).toBe(409);
    expect(reused.body).toMatchObject({ success: false, code: "REQUEST_ID_REUSED" });
    expect(reused.body.data).toBeUndefined();
    expect(await F1ResultPrediction.countDocuments({ customerId: second._id })).toBe(0);
    // Gửi lại đúng khách cũ thì vẫn nhận lại bản đã tạo.
    expect((await generate(first)).body.data.customerId).toBe(String(first._id));
    expect(await F1ResultPrediction.countDocuments()).toBe(1);
  });
});
