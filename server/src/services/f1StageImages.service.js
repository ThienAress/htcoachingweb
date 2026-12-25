import { buildVisualStages } from "../controllers/f1Customer/resultPrediction.helpers.js";
import { buildStageImageGenerationPayload } from "../controllers/f1Customer/resultPredictionImage.helpers.js";
import F1Assessment from "../models/F1Assessment.js";
import F1Intake from "../models/F1Intake.js";
import F1Media from "../models/F1Media.js";
import F1PhaseReview from "../models/F1PhaseReview.js";
import F1ResultPrediction from "../models/F1ResultPrediction.js";
import { generateStageImagesWithAI } from "./aiImageGenerator.service.js";
import { createF1MediaFromBuffer, createF1MediaFromReference, queueF1MediaDeletion } from "./f1MediaLifecycle.service.js";
import { getPrivateImageReference } from "./f1MediaStorage.service.js";

// Ảnh dự đoán của một giai đoạn, dùng chung cho web và app. Giai đoạn 1 lưu trong bản dự đoán,
// từ giai đoạn 2 lưu trong lần đánh giá đã mở ra giai đoạn đó.
export const MAX_STAGE_IMAGE_ATTEMPTS = Math.max(Number(process.env.MAX_AI_IMAGE_ATTEMPTS_PER_STAGE || 3), 1);
const RESERVATION_MS = Math.max(Number(process.env.F1_IMAGE_RESERVATION_MS || 5 * 60 * 1000), 30_000);

const problem = (status, message, code) => Object.assign(new Error(message), { status, expose: true, ...(code && { code }) });
const notClaimed = used => used >= MAX_STAGE_IMAGE_ATTEMPTS
  ? problem(400, `Giai đoạn này đã đạt giới hạn ${MAX_STAGE_IMAGE_ATTEMPTS} lần tạo ảnh`, "F1_IMAGE_ATTEMPTS_EXHAUSTED")
  : problem(409, "Một yêu cầu khác đang tạo ảnh cho giai đoạn này", "F1_IMAGE_GENERATION_IN_PROGRESS");
const beforeRequired = () => problem(400, "Cần tải ảnh mặt trước và mặt bên trước khi tạo ảnh dự đoán.", "F1_BEFORE_MEDIA_REQUIRED");
const readyMedia = (customerId, id) => id ? F1Media.findOne({ _id: id, customerId, status: "ready" }) : null;
const failureOf = error => String(error.code || "F1_IMAGE_GENERATION_FAILED").slice(0, 100);
// Lỗi từ nhà cung cấp ảnh không tính vào số lượt.
const refund = (error, path) => String(error.code || "").startsWith("AI_IMAGE_PROVIDER") ? { $inc: { [path]: -1 } } : {};
// Ảnh không phải nội dung HLV đang nhập, nên không đổi mốc sửa mà phiếu đánh giá và phiếu thiết kế dùng để dò thay đổi.
const quiet = { timestamps: false };

/** Giai đoạn N (từ 2) có kế hoạch từ lần đánh giá cuối giai đoạn N-1. */
export async function readFollowUpStage(customer, stageOrder) {
  const prediction = await F1ResultPrediction.findOne({ customerId: customer._id }).sort({ createdAt: -1 })
    .select("intakeId assessmentId customerId").lean();
  if (!prediction) throw problem(400, "Cần tạo dự đoán kết quả trước.", "F1_PREDICTION_REQUIRED");
  const review = await F1PhaseReview.findOne({ customerId: customer._id, predictionId: prediction._id, stageOrder: stageOrder - 1 });
  if (!review?.nextPhasePlan?.phaseKey) throw problem(409, `Cần đánh giá xong giai đoạn ${stageOrder - 1} trước.`, "F1_STAGE_NOT_OPEN");
  return { prediction, review };
}

/** Khảo sát gốc của lộ trình, chỉ trả về khi khách đã đồng ý lưu ảnh. */
export async function assertStageMediaConsent(prediction, customerId) {
  const intake = await F1Intake.findOne({ _id: prediction.intakeId, customerId }).select("consent bodyMetrics trainingProfileGoal").lean();
  if (!intake?.consent?.allowMediaStorage || !intake.consent.version) {
    throw problem(403, "Khách hàng chưa đồng ý lưu trữ ảnh theo phiên bản đồng ý hiện tại", "F1_MEDIA_CONSENT_REQUIRED");
  }
  return intake;
}

const discard = (ids, { actor, context }) => Promise.all(ids.map(async id => {
  const media = await F1Media.findById(id);
  await queueF1MediaDeletion({ media, actorId: actor.id, actorRole: actor.role, requestContext: context });
})).catch(() => undefined);

/** Lưu ảnh hiện tại của giai đoạn 2 trở đi, ảnh mới thay ảnh cũ cùng góc. Trả về lần đánh giá đã cập nhật. */
export async function saveFollowUpPhoto({ customer, prediction, review, stageOrder, side, buffer, actor, context }) {
  const { media } = await createF1MediaFromBuffer({
    customerId: customer._id, intakeId: prediction.intakeId, predictionId: prediction._id, stageOrder, phaseKey: review.nextPhasePlan.phaseKey,
    type: side === "side" ? "stage_side" : "stage_front", buffer, actorId: actor.id, actorRole: actor.role, requestContext: context,
  });
  const field = side === "side" ? "beforeSideMediaId" : "beforeFrontMediaId";
  const previous = await F1PhaseReview.findOneAndUpdate({ _id: review._id }, { $set: { ["visual." + field]: media._id } }, quiet);
  const oldId = previous?.visual?.[field];
  if (oldId && !oldId.equals(media._id)) await discard([oldId], { actor, context });
  return F1PhaseReview.findById(review._id);
}

/** Ảnh tư thế bản dự đoán đang dùng. Ảnh đó đã bị thay thì lấy ảnh mới nhất cùng góc. */
async function firstStagePhotos(customerId, { frontMediaId, sideMediaId } = {}) {
  const current = async (id, type) => (await readyMedia(customerId, id))
    ?? F1Media.findOne({ customerId, type, status: "ready" }).sort({ createdAt: -1, _id: -1 });
  const photos = await Promise.all([current(frontMediaId, "before_front"), current(sideMediaId, "before_side")]);
  if (photos.some(photo => !photo)) throw beforeRequired();
  return photos.map(({ _id }) => _id);
}

/** Giữ một lượt tạo ảnh cho giai đoạn 1. */
export async function claimFirstStage({ customer, prediction, phaseKey, requestId, force }) {
  const [frontId, sideId] = await firstStagePhotos(customer._id, prediction.beforeImages);
  const now = new Date();
  const reservedUntil = new Date(now.getTime() + RESERVATION_MS);
  const stage = { phaseKey, "generation.attemptCount": { $lt: MAX_STAGE_IMAGE_ATTEMPTS }, $or: [
    { imageStatus: { $ne: "generating" } }, { "generation.reservedUntil": { $lte: now } },
  ] };
  const claimed = await F1ResultPrediction.findOneAndUpdate({ _id: prediction._id, customerId: customer._id, visualStages: { $elemMatch: stage } }, {
    $set: {
      "beforeImages.frontMediaId": frontId, "beforeImages.sideMediaId": sideId,
      "visualStages.$.imageStatus": "generating", "visualStages.$.generation.reservationId": requestId,
      "visualStages.$.generation.reservedUntil": reservedUntil,
      "visualStages.$.generation.lastRequestedAt": now, "visualStages.$.generation.lastError": "",
    },
    $inc: { "visualStages.$.generation.attemptCount": 1 },
  }, { returnDocument: "after" });
  if (!claimed) {
    const latest = await F1ResultPrediction.findById(prediction._id).select("visualStages").lean();
    throw notClaimed(Number(latest?.visualStages?.find(item => item.phaseKey === phaseKey)?.generation?.attemptCount || 0));
  }
  const { images } = claimed.visualStages.find(item => item.phaseKey === phaseKey);
  // Gửi lại cùng mã sau khi lượt cũ hết hạn vẫn là lượt mới, nên phân biệt thêm bằng hạn giữ chỗ.
  const mine = { _id: prediction._id, visualStages: { $elemMatch: {
    phaseKey, "generation.reservationId": requestId, "generation.reservedUntil": reservedUntil,
  } } };
  return {
    media: { customerId: customer._id, intakeId: claimed.intakeId, predictionId: claimed._id, phaseKey },
    before: [claimed.beforeImages?.frontMediaId, claimed.beforeImages?.sideMediaId], previous: [images?.frontMediaId, images?.sideMediaId],
    payload: (frontUrl, sideUrl) => {
      const source = claimed.toObject();
      return buildStageImageGenerationPayload({
        customer, phaseKey, forceRegenerate: force, prediction: { ...source, beforeImages: { ...source.beforeImages, frontUrl, sideUrl } },
      });
    },
    save: ({ front, side, provider, model }) => F1ResultPrediction.findOneAndUpdate({
      ...mine, visualStages: { $elemMatch: { ...mine.visualStages.$elemMatch, imageStatus: "generating" } },
    }, { $set: {
      "visualStages.$.imageStatus": "generated", "visualStages.$.images.frontMediaId": front._id, "visualStages.$.images.sideMediaId": side._id,
      "visualStages.$.images.frontUrl": "", "visualStages.$.images.sideUrl": "", "visualStages.$.generation.generatedAt": new Date(),
      "visualStages.$.generation.provider": provider, "visualStages.$.generation.model": model,
      "visualStages.$.generation.lastError": "", "visualStages.$.generation.reservedUntil": null,
    } }, { returnDocument: "after" }),
    fail: error => F1ResultPrediction.updateOne(mine, { ...refund(error, "visualStages.$.generation.attemptCount"), $set: {
      "visualStages.$.imageStatus": "failed", "visualStages.$.generation.lastError": failureOf(error), "visualStages.$.generation.reservedUntil": null,
    } }),
  };
}

/** Giữ một lượt tạo ảnh cho giai đoạn 2 trở đi. */
export async function claimFollowUpStage({ customer, prediction, review, intake, stageOrder, requestId, force }) {
  const { visual = {}, nextPhasePlan: { phaseKey } } = review;
  if (!visual.beforeFrontMediaId || !visual.beforeSideMediaId) throw beforeRequired();
  const reservedUntil = new Date(Date.now() + RESERVATION_MS);
  const claimed = await F1PhaseReview.findOneAndUpdate({
    _id: review._id, "visual.attemptCount": { $lt: MAX_STAGE_IMAGE_ATTEMPTS },
    $or: [{ "visual.reservedUntil": null }, { "visual.reservedUntil": { $lt: new Date() } }],
  }, {
    $inc: { "visual.attemptCount": 1 },
    $set: {
      "visual.imageStatus": "generating", "visual.reservationId": requestId, "visual.reservedUntil": reservedUntil,
      "visual.lastError": "",
    },
  }, { returnDocument: "after", ...quiet });
  if (!claimed) throw notClaimed(Number(visual.attemptCount || 0));
  const mine = { _id: review._id, "visual.reservationId": requestId, "visual.reservedUntil": reservedUntil };
  const { beforeFrontMediaId, beforeSideMediaId, frontMediaId, sideMediaId } = claimed.visual;
  return {
    media: { customerId: customer._id, intakeId: prediction.intakeId, predictionId: prediction._id, stageOrder, phaseKey },
    before: [beforeFrontMediaId, beforeSideMediaId], previous: [frontMediaId, sideMediaId],
    payload: async (frontUrl, sideUrl) => {
      const assessment = await F1Assessment.findOne({ _id: prediction.assessmentId, customerId: customer._id }).select("overallPhysicalLevel").lean();
      const [stage] = buildVisualStages({ personalizedPath: [phaseKey], intake, assessment });
      return buildStageImageGenerationPayload({ customer, phaseKey, forceRegenerate: force, prediction: {
        beforeImages: { frontUrl, sideUrl }, visualStages: [{ ...stage, label: `Hình ảnh kỳ vọng sau giai đoạn ${stageOrder}` }],
        sourceSummary: {
          primaryGoal: intake.trainingProfileGoal?.primaryGoal || "",
          overallPhysicalLevel: review.nextOutcome?.baseline?.overallPhysicalLevel || assessment?.overallPhysicalLevel || "",
          currentWeightKg: review.actual?.weightKg ?? null, bodyFatPercent: review.actual?.bodyFatPercent ?? null,
        },
      } });
    },
    save: ({ front, side, provider, model }) => F1PhaseReview.findOneAndUpdate(mine, { $set: {
      "visual.imageStatus": "generated", "visual.frontMediaId": front._id, "visual.sideMediaId": side._id, "visual.provider": provider,
      "visual.model": model, "visual.generatedAt": new Date(), "visual.reservedUntil": null, "visual.lastError": "",
    } }, { returnDocument: "after", ...quiet }),
    fail: error => F1PhaseReview.updateOne(mine, { ...refund(error, "visual.attemptCount"), $set: {
      "visual.imageStatus": "failed", "visual.reservedUntil": null, "visual.lastError": failureOf(error),
    } }, quiet),
  };
}

/** Vẽ hai ảnh cho lượt đã giữ. Lỗi thì ghi lại vào giai đoạn, dọn ảnh dở dang rồi ném tiếp. */
export async function drawStageImages({ claim, actor, context }) {
  const created = [];
  try {
    const [front, side] = await Promise.all(claim.before.map(id => readyMedia(claim.media.customerId, id)));
    if (!front || !side) throw problem(400, "Ảnh đã tải lên không còn khả dụng, hãy tải lại.", "F1_BEFORE_MEDIA_REQUIRED");
    const { beforeImages, prompts, context: details } = await claim.payload(...await Promise.all([front, side].map(media => getPrivateImageReference(media))));
    const drawn = await generateStageImagesWithAI({ beforeImages, prompts, context: details, phaseKey: claim.media.phaseKey });
    const media = { ...claim.media, actorId: actor.id, actorRole: actor.role, requestContext: context };
    created.push((await createF1MediaFromReference({ ...media, type: "prediction_front", reference: drawn.frontUrl })).media);
    created.push((await createF1MediaFromReference({ ...media, type: "prediction_side", reference: drawn.sideUrl })).media);
    const saved = await claim.save({ front: created[0], side: created[1], provider: drawn.provider || "", model: drawn.model || "" });
    if (!saved) throw problem(409, "Lượt tạo ảnh không còn hợp lệ", "F1_IMAGE_RESERVATION_LOST");
    const kept = created.map(({ _id }) => String(_id));
    await discard(claim.previous.filter(id => id && !kept.includes(String(id))), { actor, context });
    return saved;
  } catch (error) {
    await claim.fail(error).catch(() => undefined);
    await discard(created.map(({ _id }) => _id), { actor, context });
    throw error;
  }
}
