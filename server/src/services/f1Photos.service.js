import AuditLog from "../models/AuditLog.js";
import F1Media from "../models/F1Media.js";
import { findLatestF1Intake } from "./f1Intake.service.js";
import { createF1MediaFromBuffer, queueF1MediaDeletion, recomputeIntakeMediaSummary } from "./f1MediaLifecycle.service.js";
import { getSignedReadUrl } from "./f1MediaStorage.service.js";

// Giống web: ảnh mặt trước và mặt bên lưu thêm bản `before_` để phần dự đoán kết quả dùng làm ảnh gốc.
const types = {
  front: ["posture_front", "before_front"], back: ["posture_back"], side: ["posture_side", "before_side"],
};
const secondsToRead = 300;
const problem = (status, code, message) => Object.assign(new Error(message), { status, code, expose: true });
const allowed = intake => Boolean(intake?.consent?.allowMediaStorage && intake.consent.version);
const ready = (customerId, view) => F1Media.find({ customerId, type: { $in: types[view] }, status: "ready" }).sort({ createdAt: -1, _id: -1 });

export async function listF1Photos(customer) {
  const [intake, ...latest] = await Promise.all([
    findLatestF1Intake(customer._id).select("consent").lean(),
    ...Object.keys(types).map(view => ready(customer._id, view).findOne().select("createdAt").lean()),
  ]);
  return {
    consented: allowed(intake),
    photos: Object.keys(types).flatMap((view, index) => latest[index]
      ? [{ id: String(latest[index]._id), view, createdAt: latest[index].createdAt.toISOString() }] : []),
  };
}

export async function saveF1Photo({ customer, actor, context, view, buffer }) {
  const intake = await findLatestF1Intake(customer._id).select("consent");
  if (!allowed(intake)) throw problem(403, "F1_PHOTO_CONSENT_REQUIRED", "F1 photo consent is required");
  if (!buffer?.length) throw problem(400, "INVALID_F1_PHOTO", "F1 photo is invalid");
  const saved = [];
  for (const type of types[view]) {
    try {
      saved.push(await createF1MediaFromBuffer({
        customerId: customer._id, intakeId: intake._id, type, buffer, actorId: actor.id, actorRole: actor.role, requestContext: context,
      }));
    } catch (error) {
      if (error.status === 400) throw problem(400, "INVALID_F1_PHOTO", "F1 photo is invalid");
      throw error;
    }
  }
  const kept = saved.map(({ media }) => media._id);
  // Hai máy cùng đổi một góc thì ảnh gửi sau được giữ. Gửi lại đúng ảnh đang có thì ảnh đó là bản cần giữ.
  const older = saved.some(({ idempotentReplay }) => idempotentReplay) ? {} : { $lt: kept[0] };
  for (const media of await ready(customer._id, view).find({ _id: { ...older, $nin: kept } })) {
    await queueF1MediaDeletion({ media, actorId: actor.id, actorRole: actor.role, requestContext: context });
  }
}

export async function deleteF1Photo({ customer, actor, context, view }) {
  for (const media of await ready(customer._id, view)) {
    await queueF1MediaDeletion({ media, actorId: actor.id, actorRole: actor.role, requestContext: context });
  }
  const intake = await findLatestF1Intake(customer._id).select("_id").lean();
  await recomputeIntakeMediaSummary(customer._id, intake?._id, actor.id);
}

export const openF1Photo = async ({ view, ...rest }) => openF1Media({ ...rest, media: await ready(rest.customer._id, view).findOne() });

/** Đường dẫn tạm của một ảnh riêng tư, mỗi lần mở đều ghi nhật ký. */
export async function openF1Media({ customer, actor, context, media }) {
  if (!media) throw problem(404, "F1_PHOTO_NOT_FOUND", "F1 photo was not found");
  await AuditLog.create({
    actorId: actor.id, actorRole: actor.role, action: "read_f1_media", targetType: "f1_media", targetId: media._id,
    metadata: { customerId: String(customer._id), requestId: context.requestId }, ipAddress: context.ipAddress, userAgent: context.userAgent,
  });
  const url = await getSignedReadUrl(media, secondsToRead);
  if (!url) throw problem(503, "F1_PHOTO_STORAGE_UNAVAILABLE", "F1 photo storage has no signed links");
  return { url, expiresInSeconds: secondsToRead };
}
