import { beforeEach, expect, it, vi } from "vitest";
import { f1AssessmentResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { customerFixture } from "./customerFixture.js";

const f = customerFixture();
const volume = change => ({ name: "Wall Push-Up", tier: "easy", notes: "", mode: "reps", sets: 3, value: 10, target: null, ...change });
const cardio = change => ({ name: "Treadmill Walk", tier: "advanced", notes: "", result: 30, ...change });
const form = change => ({
  revision: null, notes: "Lệch nhẹ bên trái",
  posture: { feetAnkles: "normal", knees: "knee_valgus", lphc: "normal", shouldersThoracic: "rounded_shoulders", headNeck: "normal" },
  overheadSquat: {
    anterior: { normal: false, signs: ["knees_move_inward"] }, lateral: { normal: true, signs: [] }, posterior: { normal: false, signs: [] },
  },
  metrics: {
    ...Object.fromEntries(["upperBodyPush", "upperBodyPull", "lowerBody", "coreStrength", "muscularEndurance", "coreEndurance"].map(key => [key, [volume()]])),
    cardioCapacity: [cardio()], recoveryHeartRate: [cardio({ name: "3-Min Step Test", result: 15 })],
  },
  ...change,
});
const read = (response, status = 200) => {
  expect(response.status, JSON.stringify(response.body).slice(0, 300)).toBe(status);
  expect(f1AssessmentResponse.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  return response.body.data;
};
const code = response => [response.status, response.body.code];
const subscribe = user => TrainerSubscription.create({
  userId: user.id, planCode: "professional", planTitle: "Chuyên nghiệp", billingCycle: "month", source: "admin_grant", amount: 0,
  startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000), status: "active", isActive: true,
});
let coach, asOther, customer, intake, url;

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer.init(), F1Intake.init(), F1Assessment.init()]);
  const other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer), subscribe(other)]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
  customer = await F1Customer.create({
    code: "F1-0001", fullName: "Trần Bảo Anh", age: 30, gender: "female", status: "intake_completed", readinessStatus: "ready",
    assignedTrainerId: f.trainer.id, createdBy: f.trainer.id,
  });
  intake = await F1Intake.create({
    customerId: customer._id, version: 1, isLatest: true, isDraft: false, createdBy: f.trainer.id, bodyMetrics: { restingHeartRate: 60 },
    customerInfo: { fullName: "Trần Bảo Anh", age: 30, gender: "female" }, systemFlags: { testPermission: "full_test" },
  });
  url = "/f1-customers/" + customer.id + "/assessment";
});

it("đòi Bearer, gói có khu F1 và đúng HLV phụ trách ở cả đọc và ghi", async () => {
  for (const [method, body] of [["get"], ["put", form()]]) {
    expect((await f.cookie(method, url).send(body)).status).toBe(401);
    expect(code(await f.send(method, url).send(body))).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await asOther(method, url).send(body))).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  await TrainerSubscription.updateMany({ userId: f.trainer.id }, { isActive: false, status: "expired", endDate: new Date(0) });
  for (const [method, body] of [["get"], ["put", form()]]) {
    expect(code(await coach(method, url).send(body))).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  }
  expect(await F1Assessment.countDocuments()).toBe(0);
});

it("máy chủ tự chấm điểm, lưu đúng cấu trúc web và đưa khách sang bước sau", async () => {
  const empty = read(await coach("get", url));
  expect(empty).toMatchObject({ permission: "full_test", restingHeartRate: 60, saved: null });
  expect(empty.guides.upperBodyPush.easy).toContain("Wall Push-Up");
  expect(empty.guides.recoveryHeartRate.standard).toEqual(["3-Min Step Test"]);

  const first = form();
  first.metrics.upperBodyPull = [volume({ name: "Bài riêng", tier: null, mode: "time", sets: 2, value: 40, target: { setsMin: 2, setsMax: 2, valueMin: 30, valueMax: 60 } })];
  const { saved } = read(await coach("put", url).send(first));
  expect(saved.metrics.upperBodyPush).toMatchObject({ score: 7, level: "average" });
  expect(saved.metrics.cardioCapacity).toMatchObject({ score: 10, level: "good" });
  expect(saved.metrics.upperBodyPull.tests).toEqual(first.metrics.upperBodyPull);
  expect(saved.posture).toEqual(first.posture);
  expect(saved.overheadSquat).toEqual(first.overheadSquat);

  const stored = await F1Assessment.findOne().lean();
  expect(stored).toMatchObject({ overallPhysicalLevel: saved.level, assessorNotes: first.notes, cardioAssessment: { restingHeartRate: 60 } });
  expect(String(stored.intakeId)).toBe(intake.id);
  expect(stored.strengthAssessment.upperBodyPull.exercises[0]).toMatchObject({
    source: "custom", tier: "", inputMode: "time", durationSec: 40, reps: null,
    selectedProtocol: { label: "2 hiệp × 30–60 giây", mode: "time", unit: "seconds" },
  });
  expect(stored.strengthAssessment.upperBodyPush.exercises[0]).toMatchObject({ source: "system", reps: 10, score: 10, level: "good" });
  expect(await F1Customer.findById(customer.id)).toMatchObject({ status: "assessment_completed", lastAssessmentId: stored._id });
});

it("gửi lại sau khi mất phản hồi không báo lỗi, còn bản cũ thì báo đã đổi", async () => {
  const { saved } = read(await coach("put", url).send(form()));
  expect(read(await coach("put", url).send(form())).saved.revision).toBe(saved.revision);
  expect(code(await coach("put", url).send(form({ notes: "Nội dung khác" })))).toEqual([409, "F1_ASSESSMENT_CHANGED"]);
  const next = read(await coach("put", url).send(form({ revision: saved.revision, notes: "Đã xem lại" }))).saved;
  expect(next).toMatchObject({ notes: "Đã xem lại" });
  expect(next.revision).not.toBe(saved.revision);
  expect(code(await coach("put", url).send(form({ revision: saved.revision, notes: "Sửa trên bản cũ" })))).toEqual([409, "F1_ASSESSMENT_CHANGED"]);
  expect(await F1Assessment.countDocuments()).toBe(1);
  const both = await Promise.all(["A", "B"].map(notes => coach("put", url).send(form({ revision: next.revision, notes }))));
  expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
});

it("hai máy cùng lưu lần đầu chỉ tạo một bản", async () => {
  const both = await Promise.all(["A", "B"].map(notes => coach("put", url).send(form({ notes }))));
  expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(await F1Assessment.countDocuments()).toBe(1);
});

it("khách đang hoãn, khảo sát chưa xong hoặc thiếu kết quả thì không lưu", async () => {
  const missing = form();
  missing.metrics.lowerBody = [volume({ sets: null })];
  expect(code(await coach("put", url).send(missing))).toEqual([400, "F1_ASSESSMENT_INCOMPLETE"]);
  missing.metrics.lowerBody = [];
  expect(code(await coach("put", url).send(missing))).toEqual([400, "F1_ASSESSMENT_INCOMPLETE"]);

  await F1Intake.updateOne({ _id: intake._id }, { $set: { "systemFlags.testPermission": "hold_test" } });
  expect(code(await coach("put", url).send(form()))).toEqual([409, "F1_ASSESSMENT_ON_HOLD"]);
  await F1Intake.updateOne({ _id: intake._id }, { $set: { isDraft: true } });
  expect(code(await coach("get", url))).toEqual([400, "F1_INTAKE_REQUIRED"]);
  expect(code(await coach("put", url).send(form()))).toEqual([400, "F1_INTAKE_REQUIRED"]);
  expect(await F1Assessment.countDocuments()).toBe(0);
  expect(await F1Customer.findById(customer.id)).toMatchObject({ status: "intake_completed" });
});

it("từ chối trường thừa, điểm tự khai và nội dung sai", async () => {
  const bad = [
    form({ overallPhysicalLevel: "good" }), form({ notes: " " }), form({ posture: { ...form().posture, knees: "lạ" } }),
    form({ overheadSquat: { ...form().overheadSquat, lateral: { normal: true, signs: ["low_back_arch"] } } }),
    ...[[volume({ score: 10 })], [volume({ sets: 0 })], [volume({ value: 9.5 })], [volume(), volume({ name: "wall push-up" })],
      [volume(), volume({ name: "B" }), volume({ name: "C" }), volume({ name: "D" })], [volume({ name: "x".repeat(81) })],
      [volume({ target: { setsMin: 3, setsMax: 2, valueMin: 8, valueMax: 10 } })],
    ].map(upperBodyPush => form({ metrics: { ...form().metrics, upperBodyPush } })),
  ];
  for (const body of bad) expect((await coach("put", url).send(body)).status, JSON.stringify(body).slice(0, 200)).toBe(400);
  expect(await F1Assessment.countDocuments()).toBe(0);
});

it("giữ mức web đã lưu từ trước khi có danh sách bài, và không kéo lùi khách đã qua bước sau", async () => {
  const old = { score: 6.5, level: "average", notes: "Ghi chú cũ" };
  await F1Assessment.create({
    customerId: customer._id, intakeId: intake._id, createdBy: f.trainer.id, overallPhysicalLevel: "average",
    postureAssessment: { feetAnkles: "normal", knees: "giá trị cũ" },
    strengthAssessment: { upperBodyPush: old, upperBodyPull: old, lowerBody: old, coreStrength: old },
    enduranceAssessment: { muscularEndurance: old, coreEndurance: old }, cardioAssessment: { cardioCapacity: old, recoveryHeartRate: old },
  });
  await F1Customer.updateOne({ _id: customer._id }, { $set: { status: "ai_report_generated" } });
  const { saved } = read(await coach("get", url));
  expect(saved.posture).toMatchObject({ feetAnkles: "normal", knees: null, headNeck: null });
  expect(saved.metrics.lowerBody).toEqual({ score: 6.5, level: "average", tests: [] });
  const metrics = Object.fromEntries(Object.keys(form().metrics).map(key => [key, key === "lowerBody" ? [volume()] : []]));
  const next = read(await coach("put", url).send(form({ revision: saved.revision, metrics }))).saved;
  expect(next.metrics.lowerBody).toMatchObject({ score: 7, level: "average" });
  expect(next.metrics.upperBodyPush).toEqual({ score: 6.5, level: "average", tests: [] });
  expect((await F1Assessment.findOne().lean()).strengthAssessment.upperBodyPush).toMatchObject(old);
  expect(await F1Customer.findById(customer.id)).toMatchObject({ status: "ai_report_generated" });
});
