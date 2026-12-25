import F1Intake from "../../models/F1Intake.js";
import F1Media from "../../models/F1Media.js";
import F1Assessment from "../../models/F1Assessment.js";
import F1AiReport from "../../models/F1AiReport.js";
import F1PhaseReview from "../../models/F1PhaseReview.js";
import F1ResultPrediction from "../../models/F1ResultPrediction.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";
import { buildPhaseRoadmap } from "./resultPrediction.helpers.js";
import { buildTrainerStageOne, normalizeCustomStage } from "./stageDesign.helpers.js";
import { PLAN_MODE_LABELS, describePlanMode, planModeError } from "./planMode.helpers.js";
import { createIdempotentF1Artifact } from "../../services/f1ArtifactIntegrity.service.js";
import { PREDICTION_ENGINE, buildPredictionPayload } from "../../services/f1Prediction.service.js";
import { MAX_STAGE_IMAGE_ATTEMPTS, claimFirstStage, drawStageImages } from "../../services/f1StageImages.service.js";

const mediaContentPath = (customerId, mediaId) =>
  mediaId
    ? `/api/f1-customers/${customerId}/media/${mediaId}/content`
    : "";

const serializePrediction = (prediction) => {
  if (!prediction) return null;
  const value = prediction.toObject ? prediction.toObject() : prediction;
  const customerId = String(value.customerId);
  return {
    ...value,
    beforeImages: {
      ...value.beforeImages,
      frontUrl: mediaContentPath(
        customerId,
        value.beforeImages?.frontMediaId,
      ),
      sideUrl: mediaContentPath(customerId, value.beforeImages?.sideMediaId),
    },
    visualStages: (value.visualStages || []).map((stage) => ({
      ...stage,
      images: {
        ...stage.images,
        frontUrl: mediaContentPath(customerId, stage.images?.frontMediaId),
        sideUrl: mediaContentPath(customerId, stage.images?.sideMediaId),
      },
    })),
  };
};

// Kèm cách dựng giai đoạn hiện tại để giao diện biết nên mở bước nào khi thêm giai đoạn.
const withPlanMode = (serialized, customer) =>
  serialized ? { ...serialized, planModeState: describePlanMode({ customer, prediction: serialized }) } : serialized;

const getRequestContext = (req) => ({
  requestId: req.id || "",
  ipAddress: req.ip || "",
  userAgent: req.get("user-agent") || "",
});

export const generateResultPrediction = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    const [intake, assessment, aiReport, frontMedia, sideMedia] =
      await Promise.all([
        F1Intake.findOne({ customerId: customer._id, isLatest: true }),
        F1Assessment.findOne({ customerId: customer._id }).sort({
          createdAt: -1,
        }),
        F1AiReport.findOne({ customerId: customer._id }).sort({
          createdAt: -1,
        }),
        F1Media.findOne({
          customerId: customer._id,
          type: "before_front",
          status: "ready",
        }).sort({ createdAt: -1 }),
        F1Media.findOne({
          customerId: customer._id,
          type: "before_side",
          status: "ready",
        }).sort({ createdAt: -1 }),
      ]);

    if (!intake || intake.isDraft) {
      return res.status(400).json({
        success: false,
        message:
          "Khách này chưa hoàn tất intake nên chưa thể tạo phần dự đoán.",
      });
    }
    if (!intake.consent?.allowAiAnalysis || !intake.consent?.version) {
      return res.status(403).json({
        success: false,
        message: "Khách hàng chưa đồng ý cho AI phân tích dữ liệu",
      });
    }
    if (!assessment) {
      return res.status(400).json({
        success: false,
        message:
          "Khách này chưa có đánh giá thể chất nên chưa đủ dữ liệu để dự đoán.",
      });
    }
    if (!aiReport) {
      return res.status(400).json({
        success: false,
        message:
          "Cần có AI Report trước thì hệ thống mới có thể dựng phần dự đoán kết quả.",
      });
    }

    const recommendedStartPhase =
      aiReport?.recommendations?.recommendedStartPhase || "phase_1";
    if (recommendedStartPhase === "pending_review") {
      return res.status(400).json({
        success: false,
        message:
          "Khách hiện chưa phù hợp để tạo dự đoán kết quả. PT cần review thêm tình trạng sức khỏe hoặc duyệt test trước khi tiếp tục.",
      });
    }

    // HLV tự thiết kế giai đoạn 1 hoặc để hệ thống đề xuất theo khung NASM.
    const custom = req.body.customStage ? normalizeCustomStage(req.body.customStage) : null;
    // Đã có lộ trình thì chỉ tạo lại giai đoạn 1 theo đúng cách đang dùng và chưa khoá; đổi cách phải qua "Thay đổi dự đoán".
    const existing = await F1ResultPrediction.findOne({ customerId: customer._id })
      .sort({ createdAt: -1 })
      .select("planSource requestId")
      .lean();
    if (existing && existing.requestId !== req.body.requestId) {
      if (await F1PhaseReview.exists({ customerId: customer._id, predictionId: existing._id })) {
        throw planModeError(
          "Khách đã có kết quả đánh giá giai đoạn nên không tạo lại giai đoạn 1 được. Hãy tải lại trang để xem lộ trình đang dùng.",
          "F1_PREDICTION_LOCKED",
        );
      }
      const state = describePlanMode({ customer, prediction: existing });
      if (state.locked) {
        throw planModeError(
          "Khách hàng này đã thay đổi cách dự đoán một lần nên không thể tạo lại giai đoạn 1.",
          "F1_PLAN_MODE_LOCKED",
        );
      }
      const requested = custom ? "trainer" : "system";
      if (requested !== state.initial) {
        throw planModeError(
          `Khách hàng này đang dùng cách "${PLAN_MODE_LABELS[state.initial]}". Hãy dùng "Thay đổi dự đoán" để đổi cách.`,
          "F1_PLAN_MODE_MISMATCH",
        );
      }
    }

    const result = await createIdempotentF1Artifact({
      Model: F1ResultPrediction,
      customerId: customer._id,
      sourceFields: {
        customerId: customer._id,
        intakeId: intake._id,
        assessmentId: assessment._id,
        aiReportId: aiReport._id,
      },
      sourceDocuments: [intake, assessment, aiReport],
      engineVersion: PREDICTION_ENGINE,
      requestId: req.body.requestId,
      // Bản HLV thiết kế luôn là một phiên bản mới.
      regenerate: Boolean(req.body.regenerate) || Boolean(custom),
      payload: buildPredictionPayload({
        intake,
        assessment,
        aiReport,
        frontMedia,
        sideMedia,
        custom,
        trainerId: req.user.id,
      }),
      customerUpdate: (prediction) => ({
        lastResultPredictionId: prediction._id,
      }),
      audit: {
        actorId: req.user.id,
        actorRole: req.user.role,
        action: "generate_f1_prediction",
        targetType: "f1_result_prediction",
        requestId: req.id,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      },
    });

    return res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      data: withPlanMode(serializePrediction(result.artifact), customer),
      idempotentReplay: result.idempotentReplay,
      message: result.idempotentReplay
        ? "Dự đoán đã tồn tại cho nguồn dữ liệu này"
        : "Đã tạo dự đoán kết quả thành công.",
    });
  } catch (error) {
    return next(error);
  }
};

export const getLatestResultPrediction = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    const prediction = await F1ResultPrediction.findOne({
      customerId: customer._id,
    }).sort({ createdAt: -1 });
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      success: true,
      data: withPlanMode(serializePrediction(prediction), customer),
    });
  } catch (error) {
    return next(error);
  }
};

const getSerializedStage = (prediction, phaseKey) =>
  serializePrediction(prediction)?.visualStages?.find(
    (stage) => stage.phaseKey === phaseKey,
  );

export const generateResultPredictionStageImages = async (req, res, next) => {
  try {
    const { requestId, forceRegenerate } = req.body;
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    const prediction = await F1ResultPrediction.findOne({
      _id: req.params.predictionId,
      customerId: customer._id,
    });
    if (!prediction) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy result prediction tương ứng",
      });
    }
    const phaseKey = req.params.phaseKey;
    const currentStage = prediction.visualStages.find(
      (item) => item.phaseKey === phaseKey,
    );
    if (!currentStage) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy phase tương ứng trong result prediction",
      });
    }
    const sent = currentStage.generation?.reservationId === requestId;
    if (currentStage.imageStatus === "generated" && (sent || !forceRegenerate)) {
      return res.json({
        success: true,
        data: getSerializedStage(prediction, phaseKey),
        idempotentReplay: true,
        ...(!sent && { message: "Phase này đã có ảnh AI, không cần tạo lại" }),
      });
    }

    const claim = await claimFirstStage({
      customer,
      prediction,
      phaseKey,
      requestId,
      force: forceRegenerate,
    });
    const updated = await drawStageImages({
      claim,
      actor: req.user,
      context: getRequestContext(req),
    });

    return res.json({
      success: true,
      data: {
        predictionId: updated._id,
        ...getSerializedStage(updated, phaseKey),
        maxAttempts: MAX_STAGE_IMAGE_ATTEMPTS,
      },
      message: "Đã tạo ảnh AI cho phase thành công",
    });
  } catch (error) {
    return next(error);
  }
};

// Xem trước giai đoạn 1 do HLV thiết kế: gợi ý nội dung và bảng dự đoán của hệ thống, không lưu.
export const previewStageDesign = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    const [intake, assessment, aiReport] = await Promise.all([
      F1Intake.findOne({ customerId: customer._id, isLatest: true }),
      F1Assessment.findOne({ customerId: customer._id }).sort({ createdAt: -1 }),
      F1AiReport.findOne({ customerId: customer._id }).sort({ createdAt: -1 }),
    ]);
    if (!intake || intake.isDraft || !assessment || !aiReport) {
      return res.status(400).json({
        success: false,
        message: "Cần có kết quả khảo sát, đánh giá thể chất và phân tích tự động trước khi thiết kế lộ trình.",
      });
    }
    const custom = normalizeCustomStage(req.body.customStage);
    const built = buildTrainerStageOne({ intake, assessment, aiReport, custom });
    const [systemStage] = buildPhaseRoadmap({
      personalizedPath: [custom.phaseKey],
      intake,
      assessment,
      aiReport,
    });
    const checkpoint = built.outcomeTable.phaseCheckpoints[0];
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      success: true,
      data: {
        suggestion: {
          durationWeeks: systemStage.durationWeeks,
          objective: systemStage.objective,
          entryReason: systemStage.entryReason,
          keyFocus: systemStage.keyFocus,
          expectedChanges: systemStage.expectedChanges,
          exitCriteria: systemStage.exitCriteria,
        },
        baseline: built.outcomeTable.baseline,
        systemProjected: checkpoint.systemProjected,
      },
    });
  } catch (error) {
    return next(error);
  }
};
