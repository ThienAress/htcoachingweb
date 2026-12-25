import { f1StagePhotosResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import { openF1StagePhoto, readF1StagePhotos, saveF1StagePhoto, startF1StageProjection } from "../../services/f1StagePhotos.service.js";
import { respond } from "./respond.js";

const number = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
const numbers = source => ({ weightKg: number(source?.weightKg), waistCm: number(source?.waistCm) });
const photo = media => media && { id: String(media._id), createdAt: media.createdAt.toISOString() };
const idOf = id => id ? String(id) : null;
const problems = {
  AI_IMAGE_PROVIDER_RATE_LIMITED: "busy", AI_IMAGE_PROVIDER_ERROR: "busy", AI_IMAGE_PROVIDER_REJECTED: "rejected",
  AI_IMAGE_PROVIDER_AUTH: "unavailable", AI_IMAGE_PROVIDER_NOT_CONFIGURED: "unavailable", F1_BEFORE_MEDIA_REQUIRED: "photos",
};
const change = (req, customer) => ({ customer, actor: req.coach, context: auditContext(req), stage: Number(req.params.stage) });
const owned = req => ownedF1Customer(req.params.id, req.coach.id);

async function state(customer, order) {
  const { stage, plan, consented, front, side, visual, status, limit, now, expected } = await readF1StagePhotos(customer, order);
  return {
    stage, phase: plan.phaseKey, weeks: number(plan.durationWeeks) ?? 0, consented, photos: { front: photo(front), side: photo(side) },
    projection: {
      state: status, front: idOf(visual.frontMediaId), side: idOf(visual.sideMediaId), used: Number(visual.attemptCount || 0), limit,
      problem: status === "failed" ? problems[visual.lastError] ?? "other" : null,
    },
    now: numbers(now), expected: numbers(expected),
  };
}

export const readStagePhotos = respond(f1StagePhotosResponse, async req => state(await owned(req), Number(req.params.stage)));

export const saveStagePhoto = respond(f1StagePhotosResponse, async req => {
  const customer = await owned(req);
  await saveF1StagePhoto({ ...change(req, customer), view: req.params.view, buffer: req.photo });
  return state(customer, Number(req.params.stage));
});

export const createStageProjection = respond(f1StagePhotosResponse, async req => {
  const customer = await owned(req);
  await startF1StageProjection({ ...change(req, customer), ...req.body });
  return state(customer, Number(req.params.stage));
});

export const readStagePhoto = respond(mealPhotoUrlResponse, async req => openF1StagePhoto({ ...change(req, await owned(req)), photo: req.params.photo }));
