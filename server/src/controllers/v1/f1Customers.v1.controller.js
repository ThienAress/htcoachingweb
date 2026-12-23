import mongoose from "mongoose";
import {
  deletedF1CustomersResponse, f1CustomerRemovedResponse, f1CustomerResponse, f1CustomersResponse, f1IntakeResponse,
} from "@htcoaching/contracts";
import { F1_INTAKE_DRAFT_ROOT_BY_STEP } from "../../constants/f1IntakeDraft.js";
import F1Customer from "../../models/F1Customer.js";
import {
  auditContext, insertF1Customer, listDeletedF1Customers, restoreDeletedF1Customer, softDeleteF1Customer,
} from "../../services/f1Customers.service.js";
import {
  completeF1Intake, decideF1TestPermission, findLatestF1Intake, storeF1IntakeDraft,
} from "../../services/f1Intake.service.js";
import { respond } from "./respond.js";

const rank = { intake_completed: 1, assessment_completed: 2, ai_report_generated: 3, program_started: 3 };
function stage({ status, lastResultPredictionId }) {
  if (status === "archived") return status;
  return ["intake", "assessment", "report", lastResultPredictionId ? "done" : "prediction"][rank[status] ?? 0];
}
const item = customer => ({
  id: String(customer._id), code: customer.code, name: customer.fullName,
  stage: stage(customer), readiness: customer.readinessStatus ?? "pending",
});
const reasons = (items = []) => items.map(({ label, value, values }) => ({
  label: label || "Cần kiểm tra thêm", values: values?.length ? [...values] : value ? [value] : [],
}));

async function detail(customer, known) {
  const intake = known ?? await findLatestF1Intake(customer._id).select("isDraft systemFlags").lean();
  const flags = intake && !intake.isDraft ? intake.systemFlags : undefined;
  return {
    ...item(customer), age: customer.age, gender: customer.gender, occupation: customer.occupation ?? "",
    phone: customer.phone ?? "", email: customer.email ?? "", testPermission: flags?.testPermission ?? null,
    holdReasons: reasons(flags?.holdReasons), cautionReasons: reasons(flags?.cautionReasons),
  };
}

/** Khách của HLV khác trả cùng một lỗi với khách không tồn tại, để không dò được mã. */
async function owned(req, { deleted = false } = {}) {
  const customer = await F1Customer.findOne({ _id: req.params.id, assignedTrainerId: req.coach.id, deletedAt: null });
  if (!customer) throw Object.assign(new Error("F1 customer not found"), { status: 404, code: "F1_CUSTOMER_NOT_FOUND" });
  if (customer.softDeletedAt && !deleted) {
    throw Object.assign(new Error("F1 customer is deleted"), { status: 409, code: "F1_CUSTOMER_SOFT_DELETED" });
  }
  return customer;
}
const change = (req, customer) => ({ customer, actor: req.coach, context: auditContext(req) });

export const list = respond(f1CustomersResponse, async req => {
  const customers = await F1Customer.find({ assignedTrainerId: req.coach.id, softDeletedAt: null, deletedAt: null })
    .select("code fullName status readinessStatus lastResultPredictionId").sort({ createdAt: -1 }).limit(200).lean();
  return customers.map(item);
});

export const create = respond(f1CustomerResponse, async (req, res) => {
  const { fullName, age, gender, occupation, phone, email } = req.body;
  const session = await mongoose.startSession();
  try {
    let customer;
    await session.withTransaction(async () => {
      customer = await insertF1Customer({
        actor: req.coach, session,
        fields: { fullName, age, gender, occupation, phone, email, assignedTrainerId: req.coach.id, source: "manual" },
      });
    });
    res.status(201);
    return detail(customer);
  } finally {
    await session.endSession();
  }
});

export const read = respond(f1CustomerResponse, async req => detail(await owned(req)));

export const remove = respond(f1CustomerRemovedResponse, async req => {
  const customer = await softDeleteF1Customer(change(req, await owned(req)));
  return { id: String(customer._id), purgeAt: customer.purgeAt.toISOString() };
});

export const listDeleted = respond(deletedF1CustomersResponse, async req =>
  (await listDeletedF1Customers(req.coach.id)).map(({ _id, code, fullName, purgeAt }) => ({
    id: String(_id), code, name: fullName, purgeAt: purgeAt.toISOString(),
  })));

export const restore = respond(f1CustomerResponse, async req =>
  detail(await restoreDeletedF1Customer(change(req, await owned(req, { deleted: true })))));

const signs = ["chest_pain", "dizziness", "shortness_of_breath", "radiating_pain", "balance_loss"];
const words = (value, fields) => Object.fromEntries(fields.map(field => [field, value?.[field] ?? ""]));
const numbers = (value, fields) => Object.fromEntries(fields.map(field => [field, value?.[field] ?? null]));
/** Ô chọn còn trống được lưu là chuỗi rỗng, app nhận null. */
const choices = (value, fields) => Object.fromEntries(fields.map(field => [field, value?.[field] || null]));

function survey(intake, customer) {
  const info = intake?.customerInfo ?? customer;
  const { healthScreening: health, lifestyleNutrition: life, trainingProfileGoal: goal, consent } = intake ?? {};
  return {
    started: !!intake, submitted: !!intake && !intake.isDraft, step: intake?.draftStep ?? 1,
    customerInfo: {
      ...words(info, ["fullName", "occupation", "phone", "email"]), ...numbers(info, ["age"]), ...choices(info, ["gender"]),
    },
    healthScreening: {
      hasPainNow: health?.hasPainNow ?? false, painLocation: health?.painLocation ?? [], painLevel: health?.painLevel ?? 0,
      ...words(health, ["injuries", "currentConditions", "surgeries", "medications", "doctorRestrictions"]),
      warningSigns: signs.filter(sign => health?.warningSigns?.includes(sign)),
    },
    lifestyleNutrition: {
      ...numbers(life, ["mealsPerDay", "sleepHours"]), ...choices(life, ["stressLevel", "workActivityLevel"]),
      ...words(life, ["foodAllergies"]), usuallyEatOut: life?.usuallyEatOut ?? false, drinkEnoughWater: life?.drinkEnoughWater ?? false,
    },
    bodyMetrics: numbers(intake?.bodyMetrics, ["heightCm", "weightKg", "bodyFatPercent", "waistCm", "hipCm", "restingHeartRate"]),
    trainingProfileGoal: {
      currentlyTraining: goal?.currentlyTraining ?? false, sportsHistory: goal?.sportsHistory ?? [],
      ...numbers(goal, ["trainingDaysPerWeek", "sessionDurationMinutes", "targetWeightKg"]),
      ...choices(goal, ["trainingExperience", "primaryGoal"]), ...words(goal, ["breakDuration", "targetTimeframe"]),
    },
    consent: {
      allowDataStorage: consent?.allowDataStorage ?? false, allowMediaStorage: consent?.allowMediaStorage ?? false,
      allowAiAnalysis: consent?.allowAiAnalysis ?? false,
    },
  };
}

export const readIntake = respond(f1IntakeResponse, async req => {
  const customer = await owned(req);
  return survey(await findLatestF1Intake(customer._id).lean(), customer);
});

/** Mục chọn để trống phải ghi thành chuỗi rỗng như web, vì bản ghi khảo sát không nhận null ở các ô đó. */
const stored = section => Object.fromEntries(Object.entries(section).map(([key, value]) =>
  [key, value === null && ["gender", "stressLevel", "workActivityLevel", "trainingExperience", "primaryGoal"].includes(key) ? "" : value]));

export const saveIntake = respond(f1IntakeResponse, async req => {
  const customer = await owned(req);
  const { step } = req.body;
  const root = F1_INTAKE_DRAFT_ROOT_BY_STEP[step];
  const intake = await storeF1IntakeDraft({ customer, actorId: req.coach.id, step, root, value: stored(req.body[root]) });
  return survey(intake.toObject(), customer);
});

export const submitIntake = respond(f1CustomerResponse, async req => {
  const customer = await owned(req);
  const input = Object.fromEntries(Object.values(F1_INTAKE_DRAFT_ROOT_BY_STEP).map(root => [root, stored(req.body[root])]));
  const intake = await completeF1Intake({ customer, actorId: req.coach.id, input });
  return detail(await owned(req), intake.toObject());
});

export const reviewTestPermission = respond(f1CustomerResponse, async req => {
  const { decision, note } = req.body;
  const { customer, intake } = await decideF1TestPermission({
    customer: await owned(req), actorId: req.coach.id, decision, note,
  });
  return detail(customer, intake.toObject());
});
