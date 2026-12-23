import F1PhaseReview from "../../models/F1PhaseReview.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";
import { normalizePhaseReviewInput } from "./phaseReview.input.js";
import { buildNextStage } from "./phaseReview.projection.js";
import { serializeVisual } from "./phaseReview.visual.controller.js";
import { normalizeProfile } from "./phaseReview.profile.js";
import { applyOverrides, normalizeCustomStage } from "./stageDesign.helpers.js";
import { PLAN_MODE_LABELS, describePlanMode, planModeError, planModeForStage } from "./planMode.helpers.js";
import { PHASE_META, buildPhaseRoadmap } from "./resultPrediction.helpers.js";
import F1Media from "../../models/F1Media.js";
import { queueF1MediaDeletion } from "../../services/f1MediaLifecycle.service.js";
import {
  MAX_F1_STAGES as MAX_STAGES,
  buildPhaseReview,
  buildStageGoals,
  phaseContext as contextFor,
  phaseIntake as intakeFor,
  phaseReviewInput as reviewInput,
  readPhaseChain,
} from "../../services/f1PhaseReview.service.js";

const httpError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
};

const loadChain = async (req) => {
  const customer = await F1Customer.findById(req.params.id);
  assertCustomerAccess(customer, req);
  return readPhaseChain(customer);
};

const serializeReview = (review) => ({
  _id: review._id,
  stageOrder: review.stageOrder,
  phaseKey: review.phaseKey,
  measuredAt: review.measuredAt,
  actual: review.actual,
  adherence: review.adherence,
  recommendationChecks: review.recommendationChecks,
  retests: review.retests,
  ohsa: review.ohsa,
  safety: review.safety,
  evaluation: review.evaluation,
  nextPhasePlan: review.nextPhasePlan,
  nextOutcome: review.nextOutcome,
  profile: review.profile || null,
  profileConfirmed: Boolean(review.profileConfirmedAt),
  nextPlanSource: review.nextPlanSource || "system",
  visual: serializeVisual(review),
  updatedAt: review.updatedAt,
});

const buildPayload = (chain) => {
  const reviews = chain.reviews || [];
  const nextStage = reviews.length + 1;
  // Ngữ cảnh cho lần đánh giá gần nhất (để sửa) và cho giai đoạn kế tiếp (để nhập mới).
  const contexts = {};
  for (const stageOrder of [reviews.length, nextStage]) {
    if (stageOrder < 1 || stageOrder > MAX_STAGES) continue;
    const context = contextFor(chain, stageOrder);
    if (context) {
      const own = reviews.find((item) => item.stageOrder === stageOrder);
      const base = intakeFor(chain, stageOrder);
      contexts[stageOrder] = {
        ...context,
        // Giá trị gợi ý sẵn trong form cập nhật mục tiêu cho giai đoạn kế tiếp.
        profileDefaults: own?.profile || {
          healthScreening: base.healthScreening || {},
          lifestyleNutrition: base.lifestyleNutrition || {},
          trainingProfileGoal: base.trainingProfileGoal || {},
        },
      };
    }
  }
  return {
    predictionId: chain.prediction._id,
    reviews: reviews.map(serializeReview),
    contexts,
  };
};

export const getPhaseReviews = async (req, res, next) => {
  try {
    const chain = await loadChain(req);
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      success: true,
      data: chain.prediction ? buildPayload(chain) : null,
    });
  } catch (error) {
    return next(error);
  }
};

export const savePhaseReview = async (req, res, next) => {
  try {
    const stageOrder = Number(req.params.stageOrder);
    const input = normalizePhaseReviewInput(req.body);
    const chain = await loadChain(req);
    if (!chain.prediction) {
      throw httpError(400, "Cần tạo dự đoán kết quả trước khi đánh giá cuối giai đoạn.");
    }
    if (!chain.intake || !chain.assessment || !chain.aiReport) {
      throw httpError(409, "Dữ liệu gốc của lộ trình không còn đầy đủ. Hãy tạo lại dự đoán kết quả.");
    }
    const reviewed = chain.reviews.length;
    if (stageOrder > reviewed + 1) {
      throw httpError(409, `Cần đánh giá xong giai đoạn ${reviewed + 1} trước.`);
    }
    if (stageOrder < reviewed) {
      throw httpError(409, "Chỉ sửa được lần đánh giá gần nhất.");
    }
    const previous = chain.reviews.find((item) => item.stageOrder === stageOrder - 1);
    if (previous && !previous.profileConfirmedAt) {
      throw httpError(409, `Cần cập nhật mục tiêu cho giai đoạn ${stageOrder} trước.`);
    }
    const review = buildPhaseReview({ chain, stageOrder, input });
    if (!review) {
      throw httpError(409, "Chưa có kế hoạch cho giai đoạn này.");
    }

    await F1PhaseReview.findOneAndUpdate(
      { customerId: chain.customer._id, predictionId: chain.prediction._id, stageOrder },
      { $set: { trainerId: req.user.id, ...review } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );

    const updated = await loadChain(req);
    return res.status(200).json({
      success: true,
      data: buildPayload(updated),
      message: `Đã lưu đánh giá cuối giai đoạn ${stageOrder}.`,
    });
  } catch (error) {
    return next(error);
  }
};

// Bước 2: HLV cập nhật mục tiêu, sức khỏe và lối sống rồi hệ thống dựng đề xuất và dự đoán cho giai đoạn kế tiếp.
export const saveStageProfile = async (req, res, next) => {
  try {
    const stageOrder = Number(req.params.stageOrder);
    const profile = normalizeProfile(req.body);
    const chain = await loadChain(req);
    if (!chain.prediction) {
      throw httpError(400, "Cần tạo dự đoán kết quả trước.");
    }
    if (!chain.intake || !chain.assessment || !chain.aiReport) {
      throw httpError(409, "Dữ liệu gốc của lộ trình không còn đầy đủ. Hãy tạo lại dự đoán kết quả.");
    }
    const review = chain.reviews.find((item) => item.stageOrder === stageOrder);
    if (!review) {
      throw httpError(409, `Cần lưu kết quả cuối giai đoạn ${stageOrder} trước.`);
    }
    if (stageOrder < chain.reviews.length) {
      throw httpError(409, "Chỉ sửa được lần đánh giá gần nhất.");
    }

    const { nextPhasePlan, nextOutcome } = buildStageGoals({ chain, review, profile });

    await F1PhaseReview.updateOne(
      { _id: review._id },
      {
        $set: {
          profile,
          profileConfirmedAt: new Date(),
          nextPhasePlan,
          nextOutcome,
          trainerId: req.user.id,
        },
      },
    );

    const updated = await loadChain(req);
    return res.status(200).json({
      success: true,
      data: buildPayload(updated),
      message: `Đã lưu mục tiêu và dựng lộ trình giai đoạn ${stageOrder + 1}.`,
    });
  } catch (error) {
    return next(error);
  }
};

// Dựng giai đoạn kế tiếp theo thiết kế của HLV (giai đoạn NASM, số tuần, số buổi do HLV chọn).
const buildDesignedNext = ({ chain, review, stageOrder, custom }) => {
  const base = intakeFor(chain, stageOrder, review.profile);
  const intake = {
    ...base,
    trainingProfileGoal: {
      ...(base?.trainingProfileGoal || {}),
      trainingDaysPerWeek: custom.weeklySchedule.sessionsPerWeek,
    },
  };
  const context = contextFor(chain, stageOrder, review.profile);
  const evaluation = {
    ...review.evaluation,
    decision: "advance",
    nextPhaseKey: custom.phaseKey,
    nextPhaseTitle: PHASE_META[custom.phaseKey]?.phaseTitle || "",
    blockedReason: "",
  };
  const built = buildNextStage({
    input: reviewInput(review),
    context,
    evaluation,
    intake,
    assessment: chain.assessment,
    aiReport: chain.aiReport,
    durationOverride: custom.durationWeeks,
  });
  return { built, intake };
};

const loadReviewForDesign = async (req) => {
  const stageOrder = Number(req.params.stageOrder);
  const chain = await loadChain(req);
  if (!chain.prediction || !chain.intake || !chain.assessment || !chain.aiReport) {
    throw httpError(400, "Cần có dự đoán kết quả trước.");
  }
  const review = chain.reviews.find((item) => item.stageOrder === stageOrder);
  if (!review) throw httpError(409, `Cần lưu kết quả cuối giai đoạn ${stageOrder} trước.`);
  if (stageOrder < chain.reviews.length) throw httpError(409, "Chỉ sửa được giai đoạn mới nhất.");
  return { chain, review, stageOrder };
};

export const previewNextStageDesign = async (req, res, next) => {
  try {
    const { chain, review, stageOrder } = await loadReviewForDesign(req);
    const custom = normalizeCustomStage(req.body.customStage);
    const { built, intake } = buildDesignedNext({ chain, review, stageOrder, custom });
    const [systemStage] = buildPhaseRoadmap({
      personalizedPath: [custom.phaseKey],
      intake,
      assessment: chain.assessment,
      aiReport: chain.aiReport,
    });
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      success: true,
      data: {
        suggestion: {
          durationWeeks: systemStage.durationWeeks,
          objective: systemStage.objective,
          entryReason: built.nextPhasePlan.entryReason,
          keyFocus: built.nextPhasePlan.keyFocus,
          expectedChanges: systemStage.expectedChanges,
          exitCriteria: systemStage.exitCriteria,
        },
        baseline: built.nextOutcome.baseline,
        systemProjected: built.nextOutcome.checkpoint.projected,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const saveNextStageDesign = async (req, res, next) => {
  try {
    const { chain, review, stageOrder } = await loadReviewForDesign(req);
    if (!review.profileConfirmedAt) {
      throw httpError(409, `Cần cập nhật mục tiêu cho giai đoạn ${stageOrder + 1} trước.`);
    }
    const custom = normalizeCustomStage(req.body.customStage);
    // Giai đoạn do HLV thiết kế chỉ lưu được khi giai đoạn đó thuộc cách "HLV tự thiết kế".
    const mode = planModeForStage(describePlanMode({ customer: chain.customer, prediction: chain.prediction }), stageOrder + 1);
    if (mode !== "trainer") {
      throw planModeError(
        `Khách hàng này đang dùng cách "${PLAN_MODE_LABELS[mode]}" cho giai đoạn ${stageOrder + 1}. Hãy dùng "Thay đổi dự đoán" để đổi cách.`,
        "F1_PLAN_MODE_MISMATCH",
      );
    }
    const { built } = buildDesignedNext({ chain, review, stageOrder, custom });
    const checkpoint = applyOverrides({
      checkpoint: built.nextOutcome.checkpoint,
      baseline: built.nextOutcome.baseline,
      overrides: custom.overrides,
      stageIndex: stageOrder,
    });
    const nextPhasePlan = {
      ...built.nextPhasePlan,
      durationWeeks: custom.durationWeeks,
      objective: custom.objective || built.nextPhasePlan.objective,
      entryReason: custom.entryReason || built.nextPhasePlan.entryReason,
      keyFocus: custom.keyFocus,
      expectedChanges: custom.expectedChanges,
      exitCriteria: custom.exitCriteria,
      weeklySchedule: custom.weeklySchedule,
      designedBy: req.user.id,
    };
    await F1PhaseReview.updateOne(
      { _id: review._id },
      {
        $set: {
          nextPhasePlan,
          nextOutcome: { ...built.nextOutcome, checkpoint },
          nextPlanSource: "trainer",
        },
      },
    );
    const updated = await loadChain(req);
    return res.json({
      success: true,
      data: buildPayload(updated),
      message: `Đã lưu lộ trình giai đoạn ${stageOrder + 1}.`,
    });
  } catch (error) {
    return next(error);
  }
};

// Xoá giai đoạn mới nhất: xoá lần đánh giá cuối giai đoạn trước đó cùng ảnh đã tải và ảnh dự đoán của giai đoạn.
export const deleteLatestStage = async (req, res, next) => {
  try {
    const stageOrder = Number(req.params.stageOrder);
    const chain = await loadChain(req);
    if (!chain.prediction) throw httpError(400, "Chưa có lộ trình để xoá.");
    if (stageOrder !== chain.reviews.length) {
      throw httpError(409, "Chỉ xoá được giai đoạn mới nhất.");
    }
    const review = chain.reviews.find((item) => item.stageOrder === stageOrder);
    const mediaIds = [
      review.visual?.beforeFrontMediaId,
      review.visual?.beforeSideMediaId,
      review.visual?.frontMediaId,
      review.visual?.sideMediaId,
    ].filter(Boolean);
    await F1PhaseReview.deleteOne({ _id: review._id, customerId: chain.customer._id });
    if (mediaIds.length) {
      const media = await F1Media.find({ _id: { $in: mediaIds }, customerId: chain.customer._id });
      await Promise.all(
        media.map((item) =>
          queueF1MediaDeletion({
            media: item,
            actorId: req.user.id,
            actorRole: req.user.role,
            requestContext: { requestId: req.id || "", ipAddress: req.ip || "", userAgent: req.get("user-agent") || "" },
          }).catch(() => undefined),
        ),
      );
    }
    const updated = await loadChain(req);
    return res.json({
      success: true,
      data: buildPayload(updated),
      message: `Đã xoá giai đoạn ${stageOrder + 1}.`,
    });
  } catch (error) {
    return next(error);
  }
};
