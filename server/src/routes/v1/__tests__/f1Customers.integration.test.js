import { beforeEach, expect, it, vi } from "vitest";
import {
  coachCapabilitiesResponse, deletedF1CustomersResponse, f1CustomerRemovedResponse, f1CustomerResponse, f1CustomersResponse, f1IntakeResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import AuditLog from "../../../models/AuditLog.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import F1Media from "../../../models/F1Media.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";
import { customerFixture } from "./customerFixture.js";

const f = customerFixture();
const path = "/f1-customers";
const form = change => ({
  fullName: "Trần Bảo Anh", age: 30, gender: "female", occupation: "Kế toán", phone: "0912345678", email: "Anh@Gmail.com", ...change,
});
const survey = change => ({
  customerInfo: { fullName: "Trần Bảo Anh", age: 30, gender: "female", occupation: "Kế toán", phone: "0912345678", email: "anh@gmail.com" },
  healthScreening: {
    hasPainNow: false, painLocation: [], painLevel: 0, injuries: "", currentConditions: "", surgeries: "", medications: "",
    doctorRestrictions: "", warningSigns: [], ...change,
  },
  lifestyleNutrition: {
    mealsPerDay: null, usuallyEatOut: false, foodAllergies: "", drinkEnoughWater: true, sleepHours: 7.5, stressLevel: null, workActivityLevel: "sedentary",
  },
  bodyMetrics: { heightCm: 160, weightKg: 55.5, bodyFatPercent: null, waistCm: 70, hipCm: 90, restingHeartRate: null },
  trainingProfileGoal: {
    currentlyTraining: true, trainingDaysPerWeek: 3, sessionDurationMinutes: 60, sportsHistory: ["Gym"], trainingExperience: "intermediate",
    breakDuration: "", primaryGoal: "fat_loss", targetWeightKg: null, targetTimeframe: "3 tháng",
  },
  consent: { allowDataStorage: true, allowMediaStorage: false, allowAiAnalysis: true },
});
/** Bản ghi có email của khách F1, nên không dùng bộ lọc trường chung. Mã người và trường nội bộ thì vẫn không được lộ. */
const read = (response, schema, status = 200) => {
  expect(response.status, response.body.code).toBe(status);
  expect(schema.safeParse(response.body).error).toBeUndefined();
  expect(response.headers["cache-control"]).toBe("private, no-store");
  expect(JSON.stringify(response.body)).not.toMatch(/"(_id|__v|assignedTrainerId|createdBy|notesInternal|reviewedBy|updatedBy)":/);
  return response.body.data;
};
const code = response => [response.status, response.body.code];
const rights = async (send, header = "1") => {
  const response = await send("get", "/coach-capabilities").set("X-App-F1-Customers", header);
  return read(response, coachCapabilitiesResponse).f1Enabled;
};
const subscribe = (user, planCode) => TrainerSubscription.create({
  userId: user.id, planCode, planTitle: { professional: "Chuyên nghiệp", standard: "Tiêu chuẩn" }[planCode], billingCycle: "month",
  source: "admin_grant", amount: 0, startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000),
  status: "active", isActive: true,
});
let coach, other, asOther;
const create = async change => read(await coach("post", path).send(form(change)), f1CustomerResponse, 201);

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  await Promise.all([F1Customer.init(), F1Intake.init(), F1Media.init()]);
  other = (await createTestUser({ email: "other-f1@example.com", role: "trainer" })).user;
  await Promise.all([subscribe(f.trainer, "professional"), subscribe(other, "professional")]);
  [coach, asOther] = [await f.signIn(f.trainer), await f.signIn(other)];
});

it("mọi thao tác đòi Bearer, quyền HLV và gói có khu F1", async () => {
  const url = path + "/" + "a".repeat(24);
  const intake = survey();
  const routes = [
    ["get", path], ["post", path, form()], ["get", "/deleted-f1-customers"], ["get", url], ["delete", url], ["post", url + "/restore"],
    ["get", url + "/intake"], ["patch", url + "/intake", { step: 6, consent: intake.consent }], ["post", url + "/intake/submit", intake],
    ["put", url + "/test-permission", { decision: "keep_hold", note: "" }],
  ];
  const call = (send, [method, target, body]) => send(method, target).send(body);
  const admin = await f.signIn((await createTestUser({ email: "admin-f1@example.com", role: "admin" })).user);
  for (const route of routes) {
    expect((await call(f.cookie, route)).status, route[1]).toBe(401);
    expect(code(await call(f.send, route)), route[1]).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
    expect(code(await call(admin, route)), route[1]).toEqual([403, "APP_COACH_CLIENTS_DISABLED"]);
  }
  expect([await rights(coach), await rights(f.send), await rights(admin)]).toEqual([true, false, false]);
  expect(await rights(coach, "0")).toBeUndefined();
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  expect(await rights(coach)).toBe(false);
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  await TrainerSubscription.deleteMany({ userId: f.trainer.id });
  for (const route of routes) expect(code(await call(coach, route)), route[1]).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  await subscribe(f.trainer, "standard");
  expect(await rights(coach)).toBe(false);
  const denied = await coach("get", path);
  expect(code(denied)).toEqual([403, "TRAINER_ENTITLEMENT_REQUIRED"]);
  expect(denied.body.message).toBe("Khu khách F1 chưa mở cho tài khoản của bạn.");
  expect(await F1Customer.countDocuments()).toBe(0);
});

it("tạo khách cho chính mình, tính vào hạn mức gói và không nhận trường ngoài", async () => {
  const made = await create();
  expect(made).toEqual({
    id: made.id, code: "F1-0001", name: "Trần Bảo Anh", stage: "intake", readiness: "pending", age: 30, gender: "female",
    occupation: "Kế toán", phone: "0912345678", email: "anh@gmail.com", testPermission: null, holdReasons: [], cautionReasons: [],
  });
  expect(await F1Customer.findById(made.id).lean()).toMatchObject({
    assignedTrainerId: f.trainer._id, createdBy: f.trainer._id, status: "new", source: "manual",
  });
  for (const change of [{ assignedTrainerId: other.id }, { status: "program_started" }, { originBookingId: "a".repeat(24) }, { fullName: { $gt: "" } }]) {
    expect((await coach("post", path).send(form(change))).status, JSON.stringify(change)).toBe(400);
  }
  expect((await coach("get", path + "?search=Anh")).status).toBe(400);
  await F1Customer.insertMany(Array.from({ length: 19 }, (_, index) => ({
    code: "CU-" + index, fullName: "Khách cũ " + index, age: 20, gender: "male", createdBy: f.trainer._id, assignedTrainerId: null,
  })));
  const full = await coach("post", path).send(form());
  expect(code(full)).toEqual([403, "F1_QUOTA_EXCEEDED"]);
  expect(full.body.message).not.toMatch(/nâng cấp|mua/i);
  expect(read(await coach("get", path), f1CustomersResponse)).toEqual([
    { id: made.id, code: "F1-0001", name: "Trần Bảo Anh", stage: "intake", readiness: "pending" },
  ]);
});

it("khách của HLV khác giống như không tồn tại ở mọi thao tác", async () => {
  const { id } = await create();
  const url = path + "/" + id;
  for (const target of [url, path + "/" + "b".repeat(24)]) {
    for (const response of [
      await asOther("get", target), await asOther("delete", target), await asOther("post", target + "/restore"),
      await asOther("get", target + "/intake"), await asOther("patch", target + "/intake").send({ step: 6, consent: survey().consent }),
      await asOther("post", target + "/intake/submit").send(survey()),
      await asOther("put", target + "/test-permission").send({ decision: "approve_full_test", note: "" }),
    ]) expect(code(response)).toEqual([404, "F1_CUSTOMER_NOT_FOUND"]);
  }
  expect(read(await asOther("get", path), f1CustomersResponse)).toEqual([]);
  expect(await F1Intake.countDocuments()).toBe(0);
  expect((await F1Customer.findById(id)).softDeletedAt).toBe(null);
  expect((await coach("get", path + "/abc")).status).toBe(400);
});

it("lưu nháp từng bước, đọc lại đúng phần đã nhập rồi hoàn tất", async () => {
  const { id } = await create();
  const url = path + "/" + id + "/intake";
  const full = survey();
  const first = read(await coach("get", url), f1IntakeResponse);
  expect(first).toMatchObject({ started: false, submitted: false, step: 1, customerInfo: full.customerInfo, consent: { allowDataStorage: false } });
  const bodyMetrics = { ...full.bodyMetrics, weightKg: null };
  expect(read(await coach("patch", url).send({ step: 4, bodyMetrics }), f1IntakeResponse))
    .toMatchObject({ started: true, submitted: false, step: 4, customerInfo: full.customerInfo, bodyMetrics });
  const { trainingProfileGoal } = full;
  read(await coach("patch", url).send({ step: 5, trainingProfileGoal: { ...trainingProfileGoal, trainingExperience: null, primaryGoal: null } }), f1IntakeResponse);
  expect(read(await coach("get", url), f1IntakeResponse)).toMatchObject({
    step: 5, bodyMetrics, trainingProfileGoal: { ...trainingProfileGoal, trainingExperience: null, primaryGoal: null },
  });
  expect(await F1Customer.findById(id).lean()).toMatchObject({ status: "intake_in_progress" });
  expect((await coach("patch", url).send({ step: 4, consent: full.consent })).status).toBe(400);

  expect((await coach("post", url + "/submit").send({ ...full, consent: { ...full.consent, allowDataStorage: false } })).status).toBe(400);
  expect(read(await coach("post", url + "/submit").send(full), f1CustomerResponse))
    .toMatchObject({ stage: "assessment", readiness: "ready", testPermission: "full_test", holdReasons: [], cautionReasons: [] });
  expect(await F1Intake.findOne({ customerId: id }).lean()).toMatchObject({
    isDraft: false, bodyMetrics: { bmi: 21.7, waistHipRatio: 0.78 }, consent: { collectedBy: f.trainer._id }, systemFlags: { painFlag: "none" },
  });
  const { started, submitted, step, ...saved } = read(await coach("get", url), f1IntakeResponse);
  expect({ started, submitted, step }).toEqual({ started: true, submitted: true, step: 6 });
  expect(saved).toEqual(full);
  expect(await F1Intake.countDocuments()).toBe(1);
});

it("dấu hiệu cảnh báo thì hoãn đánh giá, HLV xem lý do rồi mới quyết định", async () => {
  const { id } = await create();
  const url = path + "/" + id;
  expect(code(await coach("put", url + "/test-permission").send({ decision: "approve_full_test", note: "" }))).toEqual([400, "F1_INTAKE_REQUIRED"]);
  const held = read(await coach("post", url + "/intake/submit").send(survey({
    hasPainNow: true, painLevel: 6, painLocation: ["gối trái"], warningSigns: ["chest_pain", "balance_loss"], doctorRestrictions: "Không squat sâu",
  })), f1CustomerResponse);
  expect(held).toMatchObject({
    readiness: "hold", testPermission: "hold_test",
    holdReasons: [
      { label: "Dấu hiệu cảnh báo", values: ["Đau ngực", "Mất thăng bằng"] }, { label: "Hạn chế vận động do bác sĩ", values: ["Không squat sâu"] },
    ],
    cautionReasons: [{ label: "Mức độ đau", values: ["6"] }],
  });
  expect(read(await coach("get", url), f1CustomerResponse)).toEqual(held);
  const decided = read(await coach("put", url + "/test-permission").send({ decision: "approve_modified_test", note: " Đã xem giấy bác sĩ " }), f1CustomerResponse);
  expect(decided).toEqual({ ...held, readiness: "caution", testPermission: "modified_test" });
  expect((await F1Intake.findOne({ customerId: id }).lean()).systemFlags)
    .toMatchObject({ reviewDecision: "approve_modified_test", reviewNote: "Đã xem giấy bác sĩ", reviewedBy: f.trainer._id });
  expect((await coach("put", url + "/test-permission").send({ decision: "skip", note: "" })).status).toBe(400);
  // Mở lại khảo sát để sửa thì quyết định cũ không còn được dùng.
  read(await coach("patch", url + "/intake").send({ step: 6, consent: survey().consent }), f1IntakeResponse);
  expect(read(await coach("get", url), f1CustomerResponse)).toMatchObject({ stage: "intake", testPermission: null, holdReasons: [] });
});

it("xóa rồi khôi phục trong 7 ngày, có nhật ký, quá hạn thì thôi", async () => {
  const { id } = await create();
  const url = path + "/" + id;
  const removed = read(await coach("delete", url), f1CustomerRemovedResponse);
  expect(Math.round((new Date(removed.purgeAt) - Date.now()) / 86_400_000)).toBe(7);
  expect(read(await coach("get", path), f1CustomersResponse)).toEqual([]);
  for (const response of [await coach("get", url), await coach("get", url + "/intake"), await coach("delete", url)]) {
    expect(code(response)).toEqual([409, "F1_CUSTOMER_SOFT_DELETED"]);
  }
  expect(read(await coach("get", "/deleted-f1-customers"), deletedF1CustomersResponse))
    .toEqual([{ id, code: "F1-0001", name: "Trần Bảo Anh", purgeAt: removed.purgeAt }]);
  expect(read(await asOther("get", "/deleted-f1-customers"), deletedF1CustomersResponse)).toEqual([]);
  expect(read(await coach("post", url + "/restore"), f1CustomerResponse).name).toBe("Trần Bảo Anh");
  expect(code(await coach("post", url + "/restore"))).toEqual([409, "F1_CUSTOMER_NOT_DELETED"]);
  expect((await AuditLog.find({ targetId: id }).sort({ createdAt: 1 }).lean()).map(({ action, actorId, actorRole }) => [action, String(actorId), actorRole]))
    .toEqual([["soft_delete_f1_customer", f.trainer.id, "trainer"], ["restore_f1_customer", f.trainer.id, "trainer"]]);
  await F1Customer.updateOne({ _id: id }, { softDeletedAt: new Date(), purgeAt: new Date(Date.now() - 1000) });
  expect(code(await coach("post", url + "/restore"))).toEqual([410, "F1_RESTORE_EXPIRED"]);
});
