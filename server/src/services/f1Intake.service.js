import mongoose from "mongoose";
import F1Customer from "../models/F1Customer.js";
import F1Intake from "../models/F1Intake.js";
import F1Media from "../models/F1Media.js";
import {
  buildBiometrics, buildSystemFlags, getOrCreateDraftIntake, summarizeMedia,
} from "./f1IntakeRules.service.js";

const problem = (code, message) => Object.assign(new Error(message), { status: 400, code, expose: true });

/** Khảo sát và trạng thái khách phải đổi cùng nhau. */
const together = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
};

export const findLatestF1Intake = (customerId) => F1Intake.findOne({ customerId, isLatest: true });

/** `root` và `value` đã được nơi gọi lọc theo đúng bước. */
export const storeF1IntakeDraft = ({ customer, actorId, step, root, value }) =>
  together(async (session) => {
    const draft = await getOrCreateDraftIntake(customer, actorId, { session });
    const patch = { [root]: value, updatedBy: actorId, draftStep: step, isDraft: true };
    if (root === "bodyMetrics") {
      patch.bodyMetrics = buildBiometrics({
        ...(draft.bodyMetrics?.toObject?.() || draft.bodyMetrics || {}),
        ...value,
      });
    }
    const updated = await F1Intake.findByIdAndUpdate(
      draft._id,
      { $set: patch },
      { returnDocument: "after", runValidators: true, session },
    );
    await F1Customer.findByIdAndUpdate(
      customer._id,
      { $set: { status: "intake_in_progress", lastIntakeId: updated._id } },
      { session },
    );
    return updated;
  });

/** Phần nào không gửi thì giữ theo bản nháp. Cờ an toàn và quyền đánh giá do máy chủ tính. */
export const completeF1Intake = ({ customer, actorId, input }) =>
  together(async (session) => {
    const draft = await getOrCreateDraftIntake(customer, actorId, { session });
    const media = await F1Media.find({
      customerId: customer._id,
      intakeId: draft._id,
      status: "ready",
    }).session(session);
    const payload = {
      customerInfo: input.customerInfo || draft.customerInfo,
      healthScreening: input.healthScreening || draft.healthScreening,
      lifestyleNutrition: input.lifestyleNutrition || draft.lifestyleNutrition,
      bodyMetrics: buildBiometrics(input.bodyMetrics || draft.bodyMetrics || {}),
      trainingProfileGoal: input.trainingProfileGoal || draft.trainingProfileGoal,
      consent: {
        ...(input.consent || draft.consent),
        version: String(process.env.F1_CONSENT_VERSION || "2026-07").slice(0, 40),
        collectedAt: new Date(),
        collectedBy: actorId,
      },
      postureMediaSummary: summarizeMedia(media),
    };
    if (!payload.consent.allowDataStorage) {
      throw problem("F1_CONSENT_REQUIRED", "Cần đồng ý lưu dữ liệu sức khỏe để hoàn tất khảo sát");
    }
    const { readinessStatus, ...systemFlags } = buildSystemFlags(payload);
    const intake = await F1Intake.findByIdAndUpdate(
      draft._id,
      {
        $set: {
          ...payload,
          systemFlags,
          draftStep: 6,
          isDraft: false,
          submittedAt: new Date(),
          updatedBy: actorId,
        },
      },
      { returnDocument: "after", runValidators: true, session },
    );
    await F1Customer.findByIdAndUpdate(
      customer._id,
      {
        $set: {
          status: "intake_completed",
          readinessStatus,
          lastIntakeId: intake._id,
          consentVersion: payload.consent.version,
        },
      },
      { session },
    );
    return intake;
  });

const REVIEW_DECISIONS = {
  keep_hold: {
    readinessStatus: "hold",
    testPermission: "hold_test",
    recommendedStartPhase: "pending_review",
    medicalReviewFlag: true,
    message: "Đã giữ trạng thái hoãn đánh giá cho khách hàng",
  },
  approve_modified_test: {
    readinessStatus: "caution",
    testPermission: "modified_test",
    recommendedStartPhase: "phase_1",
    medicalReviewFlag: true,
    message: "Đã duyệt test điều chỉnh cho khách hàng",
  },
  approve_full_test: {
    readinessStatus: "ready",
    testPermission: "full_test",
    recommendedStartPhase: "phase_1",
    medicalReviewFlag: false,
    message: "Đã duyệt test đầy đủ cho khách hàng",
  },
};

/** HLV quyết định có cho khách đi tiếp hay không, sau khi đọc lý do hoãn. */
export const decideF1TestPermission = async ({ customer, actorId, decision, note }) => {
  const intake = await findLatestF1Intake(customer._id);
  if (!intake || intake.isDraft) {
    throw problem("F1_INTAKE_REQUIRED", "Khách hàng chưa có khảo sát hoàn chỉnh để HLV xem xét");
  }
  if (!Object.hasOwn(REVIEW_DECISIONS, decision)) {
    throw problem("F1_REVIEW_INVALID", "Quyết định review không hợp lệ");
  }
  const { readinessStatus, message, ...flags } = REVIEW_DECISIONS[decision];

  intake.systemFlags = {
    ...(intake.systemFlags?.toObject?.() || intake.systemFlags || {}),
    painFlag: intake.systemFlags?.painFlag || "none",
    holdReasons: intake.systemFlags?.holdReasons || [],
    cautionReasons: intake.systemFlags?.cautionReasons || [],
    ...flags,
    reviewDecision: decision,
    reviewNote: note,
    reviewedBy: actorId,
    reviewedAt: new Date(),
  };
  intake.updatedBy = actorId;
  await intake.save();

  customer.readinessStatus = readinessStatus;
  customer.lastIntakeId = intake._id;
  await customer.save();
  return { customer, intake, message };
};
