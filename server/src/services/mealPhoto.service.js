import mongoose from "mongoose";
import sharp from "sharp";
import { setTimeout as delay } from "node:timers/promises";
import AuthSession from "../models/AuthSession.js";
import AuditLog from "../models/AuditLog.js";
import DailyJournal from "../models/DailyJournal.js";
import MealPhoto from "../models/MealPhoto.js";
import { activeSessions } from "./authSessionDevices.service.js";
import { assertTrainerJournalRead, journalError } from "./dailyJournalAccess.service.js";
import { assertCustomerJournalRead } from "./dailyJournalRead.service.js";
import { removeMealPhotos } from "./accountDeletionMedia.service.js";
import { newMealStorageKey, uploadMealImage, signMealImage } from "./imageMedia.service.js";

const missing = () => journalError(404, "Không tìm thấy ảnh bữa ăn.", "MEAL_PHOTO_NOT_FOUND");
const invalid = () => journalError(400, "Ảnh không hợp lệ.", "INVALID_MEAL_PHOTO");
const busy = () => journalError(503, "Ảnh đang được xử lý.", "MEAL_PHOTO_BUSY");
export const MAX_MEAL_PHOTO_BYTES = 5 * 1024 * 1024;

const supportedImage = bytes => {
  const ascii = (start, end) => bytes.toString("latin1", start, end);
  return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    || bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    || (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    || (ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "hevx"].includes(ascii(8, 12)));
};

/** Kiểm nội dung thật của tệp rồi mã hoá lại, bỏ EXIF và vị trí. */
export const encodePhoto = async buffer => {
  if (!buffer?.length || buffer.length > MAX_MEAL_PHOTO_BYTES || !supportedImage(buffer)) throw invalid();
  try {
    return await sharp(buffer, { limitInputPixels: 64_000_000, failOn: "error" })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw invalid();
  }
};

const result = doc => ({ photoId: String(doc._id) });

const reserveUpload = async (key, authSessionId, { width, height, size }) =>
  mongoose.connection.transaction(async session => {
    // Ghi trên cùng phiên để giao dịch xoá tài khoản không bỏ sót lượt tải mới.
    const active = await AuthSession.updateOne(
      { _id: authSessionId, ...activeSessions(key.userId) },
      { $set: { lastUsedAt: new Date() } }, { session },
    );
    if (!active.matchedCount) throw journalError(401, "Vui lòng đăng nhập lại.", "SESSION_INVALID");
    const [doc] = await MealPhoto.create([{
      ...key, width, height, bytes: size, storageKey: newMealStorageKey(),
    }], { session });
    return doc;
  });

const uploadOnce = async (key, authSessionId, buffer) => {
  let existing = await MealPhoto.findOne(key).lean();
  if (existing?.readyAt) return result(existing);
  if (existing && Date.now() - existing.createdAt.getTime() > 5 * 60_000) {
    // Dọn phần giữ chỗ của tiến trình đã dừng giữa chừng.
    await mongoose.connection.transaction(session => removeMealPhotos({ _id: existing._id, readyAt: null }, session));
    existing = null;
  }
  if (!existing) {
    const { data, info } = await encodePhoto(buffer);
    let reservation;
    try {
      reservation = await reserveUpload(key, authSessionId, info);
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    if (reservation) {
      const filter = { _id: reservation._id, readyAt: null };
      try {
        await uploadMealImage(reservation.storageKey, data);
      } catch {
        await mongoose.connection.transaction(session => removeMealPhotos(filter, session));
        throw busy();
      }
      const updated = await MealPhoto.updateOne(filter, { $set: { readyAt: new Date() } });
      if (!updated.matchedCount) throw missing();
      return result(reservation);
    }
  }
  // Máy chủ khác đang tải ảnh với cùng mã.
  for (let attempt = 0; attempt < 12; attempt++) {
    const photo = await MealPhoto.findOne(key).select("readyAt").lean();
    if (photo?.readyAt) return result(photo);
    if (!photo) break;
    await delay(100);
  }
  throw busy();
};

const uploads = new Map();

export const uploadMealPhoto = async ({ actor, authSessionId, clientKey, buffer }) => {
  await assertCustomerJournalRead(actor.id, actor.role);
  const key = { userId: actor.id, clientKey: clientKey.toLowerCase() };
  const tag = key.userId + ":" + key.clientKey;
  if (uploads.has(tag)) return uploads.get(tag);
  const task = uploadOnce(key, authSessionId, buffer);
  uploads.set(tag, task);
  try {
    return await task;
  } finally {
    uploads.delete(tag);
  }
};

export const syncMealPhotos = async ({ userId, dateKey, before, after, session }) => {
  const removed = new Set(before.filter(item => item.photoId).map(item => String(item.photoId)));
  for (const { photoId, entryId } of after) {
    if (!photoId) continue;
    const key = { _id: photoId, userId, readyAt: { $ne: null } };
    const linked = await MealPhoto.updateOne({
      ...key, $or: [{ status: "pending" }, { status: "attached", dateKey, entryId }],
    }, { $set: { status: "attached", dateKey, entryId } }, { session });
    if (!linked.matchedCount) {
      if (!await MealPhoto.exists(key).session(session)) throw missing();
      throw journalError(409, "Ảnh đã gắn với bữa khác.", "MEAL_PHOTO_IN_USE");
    }
    removed.delete(String(photoId));
  }
  if (!removed.size) return 0;
  return removeMealPhotos({ userId, dateKey, _id: { $in: [...removed] } }, session);
};

export const getMealPhotoUrl = async ({ actor, photoId, web = false, coachReport = null }) => {
  const filter = { _id: photoId, readyAt: { $ne: null } };
  if (coachReport) {
    if (String(coachReport.clientId) === String(actor.id)) throw missing();
    filter.userId = coachReport.clientId;
  } else if (!web) filter.userId = actor.id;
  const photo = await MealPhoto.findOne(filter).select("+storageKey").lean();
  if (!photo) throw missing();
  if (String(photo.userId) !== String(actor.id)) {
    if (photo.status !== "attached" || !["trainer", "admin"].includes(actor.role)) throw missing();
    try {
      await assertTrainerJournalRead({ actor, clientId: photo.userId });
    } catch (error) {
      if ([403, 404, 409].includes(error.statusCode)) throw missing();
      throw error;
    }
    const journal = await DailyJournal.exists({
      clientId: photo.userId, dateKey: photo.dateKey,
      ...(coachReport ? { _id: coachReport._id, "nutrition.submittedAt": { $type: "date" } } : {}),
      "nutrition.entries": { $elemMatch: {
        entryId: photo.entryId, photoId, ...(coachReport ? { status: "eaten" } : {}),
      } },
    });
    if (!journal) throw missing();
    if (actor.role === "admin") {
      await AuditLog.create({
        actorId: actor.id, actorRole: "admin", action: "read_daily_journal",
        targetType: "daily_journal", targetId: journal._id, metadata: {},
      });
    }
  }
  return signMealImage(photo.storageKey);
};
