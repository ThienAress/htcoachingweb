// Ảnh của giai đoạn 2 trở đi: HLV tải ảnh hiện tại (mặt trước, mặt bên) của khách rồi tạo ảnh dự đoán
// cho giai đoạn đó, giống giai đoạn 1 nhưng bắt đầu từ ảnh mới thay vì ảnh khảo sát ban đầu.
import { F1Customer, assertCustomerAccess } from "./shared.js";
import {
  MAX_STAGE_IMAGE_ATTEMPTS,
  assertStageMediaConsent,
  claimFollowUpStage,
  drawStageImages,
  readFollowUpStage,
  saveFollowUpPhoto,
} from "../../services/f1StageImages.service.js";

const contentPath = (customerId, mediaId) =>
  mediaId ? `/api/f1-customers/${customerId}/media/${mediaId}/content` : "";

export const serializeVisual = (review) => {
  const visual = review.visual || {};
  const customerId = String(review.customerId);
  return {
    beforeFrontUrl: contentPath(customerId, visual.beforeFrontMediaId),
    beforeSideUrl: contentPath(customerId, visual.beforeSideMediaId),
    imageStatus: visual.imageStatus || "descriptor_only",
    frontUrl: contentPath(customerId, visual.frontMediaId),
    sideUrl: contentPath(customerId, visual.sideMediaId),
    attemptCount: Number(visual.attemptCount || 0),
    maxAttempts: MAX_STAGE_IMAGE_ATTEMPTS,
    lastError: visual.lastError || "",
  };
};

const getRequestContext = (req) => ({
  requestId: req.id || "",
  ipAddress: req.ip || "",
  userAgent: req.get("user-agent") || "",
});

const loadFollowUp = async (req) => {
  const stageOrder = Number(req.params.stageOrder);
  const customer = await F1Customer.findById(req.params.id);
  assertCustomerAccess(customer, req);
  return { customer, stageOrder, ...(await readFollowUpStage(customer, stageOrder)) };
};

export const uploadStagePhoto = async (req, res, next) => {
  try {
    const { customer, prediction, review, stageOrder } = await loadFollowUp(req);
    if (!req.file?.buffer) {
      const error = new Error("Vui lòng tải file ảnh lên");
      error.status = 400;
      error.expose = true;
      throw error;
    }
    await assertStageMediaConsent(prediction, customer._id);
    const saved = await saveFollowUpPhoto({
      customer,
      prediction,
      review,
      stageOrder,
      side: req.body.side,
      buffer: req.file.buffer,
      actor: req.user,
      context: getRequestContext(req),
    });

    return res.json({
      success: true,
      data: serializeVisual(saved),
      message: "Đã tải ảnh lên",
    });
  } catch (error) {
    return next(error);
  }
};

export const generateStageVisual = async (req, res, next) => {
  try {
    const { customer, prediction, review, stageOrder } = await loadFollowUp(req);
    const intake = await assertStageMediaConsent(prediction, customer._id);
    if (review.visual?.imageStatus === "generated" && !req.body.forceRegenerate) {
      return res.json({
        success: true,
        data: serializeVisual(review),
        idempotentReplay: true,
        message: "Giai đoạn này đã có ảnh dự đoán",
      });
    }
    const claim = await claimFollowUpStage({
      customer,
      prediction,
      review,
      intake,
      stageOrder,
      requestId: req.body.requestId,
      force: req.body.forceRegenerate,
    });
    const updated = await drawStageImages({
      claim,
      actor: req.user,
      context: getRequestContext(req),
    });

    return res.json({
      success: true,
      data: serializeVisual(updated),
      message: "Đã tạo ảnh dự đoán cho giai đoạn",
    });
  } catch (error) {
    return next(error);
  }
};
