import F1Media from "../models/F1Media.js";
import F1ResultPrediction from "../models/F1ResultPrediction.js";
import { safeLog } from "../utils/safeLogger.js";
import { openF1Media, saveF1Photo } from "./f1Photos.service.js";
import {
  MAX_STAGE_IMAGE_ATTEMPTS, assertStageMediaConsent, claimFirstStage, claimFollowUpStage, drawStageImages, readFollowUpStage, saveFollowUpPhoto,
} from "./f1StageImages.service.js";

const problem = (status, code) => Object.assign(new Error("F1 stage photos are not available"), { status, code, expose: true });
const latest = (customerId, type) => F1Media.findOne({ customerId, type, status: "ready" }).sort({ createdAt: -1, _id: -1 }).select("createdAt").lean();
const byId = (customerId, id) => id ? F1Media.findOne({ _id: id, customerId, status: "ready" }).select("createdAt").lean() : null;

/** Giai đoạn 1 dùng luôn ảnh tư thế của khách, và ảnh dự đoán nằm trong bản dự đoán. */
async function firstStage(customer) {
  const prediction = await F1ResultPrediction.findOne({ customerId: customer._id }).sort({ createdAt: -1 });
  const plan = prediction?.phaseRoadmap?.[0];
  if (!plan?.phaseKey) throw problem(409, "F1_STAGE_NOT_OPEN");
  const { imageStatus, images, generation } = prediction.visualStages.find(item => item.phaseKey === plan.phaseKey) ?? {};
  const [front, side] = await Promise.all(["before_front", "before_side"].map(type => latest(customer._id, type)));
  const { baseline, phaseCheckpoints } = prediction.outcomeTable ?? {};
  return {
    prediction, plan, front, side, now: baseline, expected: phaseCheckpoints?.[0]?.projected,
    visual: { ...generation?.toObject?.() ?? generation, imageStatus, frontMediaId: images?.frontMediaId, sideMediaId: images?.sideMediaId },
  };
}

async function laterStage(customer, stage) {
  const { prediction, review } = await readFollowUpStage(customer, stage);
  if (!review.profileConfirmedAt) throw problem(409, "F1_STAGE_NOT_OPEN");
  const visual = review.visual ?? {};
  const [front, side] = await Promise.all([visual.beforeFrontMediaId, visual.beforeSideMediaId].map(id => byId(customer._id, id)));
  const { baseline, checkpoint } = review.nextOutcome ?? {};
  return { prediction, review, plan: review.nextPhasePlan, front, side, visual, now: baseline, expected: checkpoint?.projected };
}

const open = (customer, stage) => stage === 1 ? firstStage(customer) : laterStage(customer, stage);
const consentOf = (prediction, customer) => assertStageMediaConsent(prediction, customer._id).catch(error => {
  if (error.code === "F1_MEDIA_CONSENT_REQUIRED") return null;
  throw error;
});
// Server tắt giữa chừng thì lượt đang vẽ coi như hỏng khi hết hạn giữ chỗ.
const drawing = ({ imageStatus, reservedUntil }) => imageStatus === "generating" && reservedUntil > new Date();

export async function readF1StagePhotos(customer, stage) {
  const state = await open(customer, stage);
  const { visual } = state;
  return {
    ...state, stage, consented: Boolean(await consentOf(state.prediction, customer)), limit: MAX_STAGE_IMAGE_ATTEMPTS,
    status: drawing(visual) ? "working" : visual.imageStatus === "generated" ? "ready" : ["generating", "failed"].includes(visual.imageStatus) ? "failed" : "none",
  };
}

export async function saveF1StagePhoto({ customer, actor, context, stage, view, buffer }) {
  const { prediction, review, visual } = await open(customer, stage);
  if (drawing(visual)) throw problem(409, "F1_IMAGE_GENERATION_IN_PROGRESS");
  if (stage === 1) return saveF1Photo({ customer, actor, context, view, buffer });
  await assertStageMediaConsent(prediction, customer._id);
  if (!buffer?.length) throw problem(400, "INVALID_F1_PHOTO");
  try {
    return await saveFollowUpPhoto({ customer, prediction, review, stageOrder: stage, side: view, buffer, actor, context });
  } catch (error) {
    throw error.status === 400 ? problem(400, "INVALID_F1_PHOTO") : error;
  }
}

/** Giữ lượt rồi trả lời ngay, phần vẽ chạy tiếp vì mất vài phút. Gửi lại cùng `requestId` thì không tính thêm lượt. */
export async function startF1StageProjection({ customer, actor, context, stage, requestId, again }) {
  const { prediction, review, visual, plan, front, side } = await open(customer, stage);
  if (visual.reservationId === requestId || drawing(visual) || (visual.imageStatus === "generated" && !again)) return;
  const intake = await assertStageMediaConsent(prediction, customer._id);
  if (!front || !side) throw problem(400, "F1_BEFORE_MEDIA_REQUIRED");
  const shared = { customer, prediction, requestId, force: again };
  if (stage === 1) {
    // HLV có thể đã đổi ảnh tư thế sau khi dự đoán, nên lấy đúng hai ảnh đang có.
    await F1ResultPrediction.updateOne({ _id: prediction._id }, { $set: { "beforeImages.frontMediaId": front._id, "beforeImages.sideMediaId": side._id } });
  }
  const claim = await (stage === 1 ? claimFirstStage({ ...shared, phaseKey: plan.phaseKey })
    : claimFollowUpStage({ ...shared, review, intake, stageOrder: stage })).catch(error => {
    if (error.code !== "F1_IMAGE_GENERATION_IN_PROGRESS") throw error;
  });
  if (claim) void drawStageImages({ claim, actor, context }).catch(error => {
    safeLog.warn("f1.stage_projection_failed", String(error.code || "F1_IMAGE_GENERATION_FAILED"), { requestId: context.requestId });
  });
}

export async function openF1StagePhoto({ customer, actor, context, stage, photo }) {
  const { front, side, visual } = await open(customer, stage);
  const id = { front: front?._id, side: side?._id, "projected-front": visual.frontMediaId, "projected-side": visual.sideMediaId }[photo];
  const media = id ? await F1Media.findOne({ _id: id, customerId: customer._id, status: "ready" }) : null;
  return openF1Media({ customer, actor, context, media });
}
