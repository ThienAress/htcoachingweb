import {
  afterAll,
  afterEach,
  beforeAll,
  expect,
  it,
} from "vitest";
import request from "supertest";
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
import F1Assessment from "../../models/F1Assessment.js";
import F1Customer from "../../models/F1Customer.js";
import F1Intake from "../../models/F1Intake.js";
import F1Media from "../../models/F1Media.js";
import TrainerSubscription from "../../models/TrainerSubscription.js";

let app;

const createTrainer = async (email) => {
  const actor = await createTestUser({ email, role: "trainer" });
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

const createCustomer = (trainerId, suffix) =>
  F1Customer.create({
    code: `F1-SUBMIT-${suffix}`,
    fullName: "Khach Hang F1",
    age: 30,
    gender: "female",
    phone: "0912345678",
    email: `f1-submit-${suffix}@example.com`,
    assignedTrainerId: trainerId,
    createdBy: trainerId,
  });

// Mirrors what F1IntakeWizard sends for a customer who is not training and
// skipped the optional lifestyle fields (undefined values are dropped by JSON).
const notTrainingPayload = (overrides = {}) => ({
  customerInfo: {
    fullName: "Khach Hang F1",
    age: 30,
    gender: "female",
    occupation: "",
    phone: "0912345678",
    email: "",
  },
  healthScreening: {
    hasPainNow: false,
    painLocation: [],
    painLevel: 0,
    injuries: "Trật vai cũ",
    currentConditions: "",
    surgeries: "",
    medications: "",
    doctorRestrictions: "",
    warningSigns: [],
  },
  lifestyleNutrition: {
    usuallyEatOut: false,
    foodAllergies: "",
    drinkEnoughWater: true,
    stressLevel: "",
    workActivityLevel: "",
  },
  bodyMetrics: { heightCm: 160, weightKg: 55, bmi: 21.5, waistHipRatio: null },
  trainingProfileGoal: {
    currentlyTraining: false,
    sportsHistory: [],
    trainingExperience: "none",
    breakDuration: "",
    primaryGoal: "fat_loss",
    targetTimeframe: "3 tháng",
    ...overrides.trainingProfileGoal,
  },
  postureMediaSummary: {
    frontImageUploaded: false,
    backImageUploaded: false,
    sideImageUploaded: false,
  },
  consent: {
    allowDataStorage: true,
    allowMediaStorage: true,
    allowAiAnalysis: true,
  },
});

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/f1-customers", f1CustomerRoutes);
  app.use(errorHandler);
  // The submit runs in a transaction; build indexes first so MongoDB does not
  // abort it with "catalog changes" on a fresh in-memory database.
  await Promise.all([F1Customer.init(), F1Intake.init(), F1Media.init()]);
});
afterEach(clearCollections);
afterAll(teardownTestDB);

const exercise = (overrides = {}) => ({
  name: "Hít đất tường (Wall Push-Up)",
  source: "system",
  tier: "easy",
  inputMode: "reps",
  sets: 3,
  reps: 10,
  score: 7,
  level: "average",
  ...overrides,
});

const assessmentBody = ({ exercises, overheadSquat } = {}) => ({
  movementAssessment: {
    overheadSquat: overheadSquat || { anterior: [], lateral: [], posterior: [] },
  },
  strengthAssessment: {
    upperBodyPush: { score: 7, level: "average", exercises: exercises || [exercise()] },
    upperBodyPull: { score: 6, level: "average" },
    lowerBody: { score: 6, level: "average" },
    coreStrength: { score: 6, level: "average" },
  },
  enduranceAssessment: {
    muscularEndurance: { score: 6, level: "average" },
    coreEndurance: { score: 6, level: "average" },
  },
  cardioAssessment: {
    cardioCapacity: { score: 6, level: "average" },
    recoveryHeartRate: { score: 6, level: "average" },
  },
});

const completeForm = {
  ...assessmentBody(),
  postureAssessment:{feetAnkles:"normal",knees:"normal",lphc:"normal",shouldersThoracic:"normal",headNeck:"normal"},
  assessorNotes:"Lần đầu",
};

it("làm lại khảo sát rồi sửa đánh giá thì khách đi tiếp, không kẹt ở bước khảo sát",async()=>{
  const trainer=await createTrainer("coach-retest@example.com");
  const customer=await createCustomer(trainer.user._id,"AGAIN");
  await F1Assessment.init();
  const path="/api/f1-customers/"+customer._id;
  const send=(method,route,body)=>withAuth(request(app)[method](path+route),trainer.accessToken).send(body);
  expect((await send("post","/intake/submit",notTrainingPayload())).status).toBe(200);
  const created=await send("post","/assessments",completeForm);
  expect(created.status).toBe(201);
  expect((await F1Customer.findById(customer._id)).status).toBe("assessment_completed");
  expect((await send("post","/intake/submit",notTrainingPayload())).status).toBe(200);
  const latest=await send("get","/assessments/latest");
  expect(latest.body.data._id).toBe(created.body.data._id);
  const changed=await send("patch","/assessments/"+created.body.data._id,{ ...completeForm,assessorNotes:"Lần sau" });
  expect(changed.status).toBe(200);
  const after=await F1Customer.findById(customer._id);
  expect(changed.body.data.assessorNotes).toBe("Lần sau");
  expect(after.status).toBe("assessment_completed");
});

it("đánh giá đã có mà gửi nội dung khác thì báo, gửi lặp đúng nội dung thì trả bản cũ",async()=>{
  const trainer=await createTrainer("coach-repost@example.com");
  const customer=await createCustomer(trainer.user._id,"REPOST");
  await F1Assessment.init();
  const post=(path,body)=>withAuth(request(app).post("/api/f1-customers/"+customer._id+path),trainer.accessToken).send(body);
  expect((await post("/intake/submit",notTrainingPayload())).status).toBe(200);
  const created=await post("/assessments",completeForm);
  expect(created.status).toBe(201);
  const second=await post("/assessments",{...completeForm,assessorNotes:"Lần sau"});
  const saved=await F1Assessment.findById(created.body.data._id);
  expect([second.status, second.body.code]).toEqual([409, "F1_ASSESSMENT_EXISTS"]);
  expect(saved.assessorNotes).toBe("Lần đầu");
  const again=await post("/assessments",completeForm);
  expect([again.status, again.body.data._id]).toEqual([201, created.body.data._id]);
});
