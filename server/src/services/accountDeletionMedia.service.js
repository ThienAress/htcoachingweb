import mongoose from "mongoose";
import MealPhoto from "../models/MealPhoto.js";
import { deleteImageAsset, isOwnedImageAsset, mealImageAsset } from "./imageMedia.service.js";
import AccountDeletionMediaJob from "../models/AccountDeletionMediaJob.js";
import { createRecurringJob } from "../operations/recurringJob.js";
import {
  deleteCoachingMediaAsset,
  isDeletableCoachingMedia,
} from "./coachingPrivateMedia.service.js";

const retryAt = (attempts, now) =>
  new Date(now.getTime() + Math.min(2 ** Math.min(attempts, 8), 360) * 60_000);
const CLAIM_TIMEOUT_MS = Math.max(
  Number(process.env.ACCOUNT_DELETION_MEDIA_CLAIM_TIMEOUT_MS || 10 * 60 * 1000),
  30_000,
);

const safeErrorCode = (error) =>
  String(error?.code || error?.name || "PROVIDER_FAILURE")
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 80);

export const enqueueAccountDeletionMedia = async ({
  targetUserId,
  assets,
  session,
  nextAttemptAt = new Date(),
}) => {
  const uniqueAssets = new Map();
  for (const asset of assets || []) {
    if (isDeletableCoachingMedia(asset) || isOwnedImageAsset(asset)) {
      uniqueAssets.set(`${asset.provider}:${asset.storageKey}`, asset);
    }
  }
  if (uniqueAssets.size === 0) return 0;

  const result = await AccountDeletionMediaJob.bulkWrite(
    [...uniqueAssets.values()].map((asset) => ({
      updateOne: {
        filter: {
          targetUserId,
          "asset.provider": asset.provider,
          "asset.storageKey": asset.storageKey,
        },
        update: {
          $setOnInsert: {
            targetUserId,
            asset,
            status: "pending",
            attempts: 0,
            nextAttemptAt,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false, session },
  );
  return result.upsertedCount;
};

export const processAccountDeletionMediaJobs = async ({
  targetUserId = null,
  batchSize = 20,
  imagesOnly = false,
  now = new Date(),
} = {}) => {
  const filter = {
    nextAttemptAt: { $lte: now },
    $or: [
      { status: { $in: ["pending", "failed"] } },
      {
        status: "processing",
        claimedAt: { $lte: new Date(now.getTime() - CLAIM_TIMEOUT_MS) },
      },
    ],
    ...(targetUserId ? { targetUserId } : {}),
    ...(imagesOnly ? { "asset.resourceType": "image" } : {}),
  };
  const candidates = await AccountDeletionMediaJob.find(filter)
    .select("_id")
    .sort({ nextAttemptAt: 1, _id: 1 })
    .limit(Math.min(Math.max(Number(batchSize) || 20, 1), 100))
    .lean();
  const summary = { completed: 0, failed: 0 };

  for (const candidate of candidates) {
    const job = await AccountDeletionMediaJob.findOneAndUpdate(
      {
        _id: candidate._id,
        nextAttemptAt: { $lte: now },
        $or: [
          { status: { $in: ["pending", "failed"] } },
          {
            status: "processing",
            claimedAt: { $lte: new Date(now.getTime() - CLAIM_TIMEOUT_MS) },
          },
        ],
      },
      {
        $set: { status: "processing", claimedAt: now },
        $inc: { attempts: 1 },
      },
      { returnDocument: "after" },
    );
    if (!job) continue;

    try {
      const providerResult = job.asset.resourceType === "image"
        ? await deleteImageAsset(job.asset)
        : await deleteCoachingMediaAsset(job.asset);
      if (!providerResult?.deleted && !providerResult?.notFound) {
        throw Object.assign(new Error("Provider did not confirm media deletion"), {
          code: "PROVIDER_DELETE_UNCONFIRMED",
        });
      }
      await AccountDeletionMediaJob.updateOne(
        { _id: job._id, status: "processing", claimedAt: job.claimedAt },
        {
          $set: {
            status: "completed",
            completedAt: now,
            claimedAt: null,
            lastErrorCode: "",
          },
        },
      );
      summary.completed += 1;
    } catch (error) {
      await AccountDeletionMediaJob.updateOne(
        { _id: job._id, status: "processing", claimedAt: job.claimedAt },
        {
          $set: {
            status: "failed",
            nextAttemptAt: retryAt(job.attempts, now),
            claimedAt: null,
            lastErrorCode: safeErrorCode(error),
          },
        },
      );
      summary.failed += 1;
    }
  }

  return summary;
};

// Xoá tài liệu và ghi việc dọn tệp trong cùng giao dịch với thay đổi nghiệp vụ.
export const removeMealPhotos = async (filter, session) => {
  const photos = await MealPhoto.find(filter).select("+storageKey").session(session).lean();
  if (!photos.length) return 0;
  const byOwner = Map.groupBy(photos, photo => String(photo.userId));
  for (const [targetUserId, items] of byOwner) {
    const assets = items.map(mealImageAsset);
    if (!assets.every(isOwnedImageAsset)) throw new Error("Unexpected meal image reference");
    // Khách có thể xoá tài khoản ngay trong lúc tải lên.
    // Với ảnh đang tải, đợi qua thời hạn của nhà cung cấp trước khi kiểm tra tệp.
    for (const ready of [true, false]) {
      const batch = assets.filter((_, index) => Boolean(items[index].readyAt) === ready);
      if (batch.length) {
        await enqueueAccountDeletionMedia({
          targetUserId, assets: batch, session,
          nextAttemptAt: new Date(Date.now() + (ready ? 0 : 120_000)),
        });
      }
    }
  }
  const result = await MealPhoto.deleteMany({ _id: { $in: photos.map(photo => photo._id) } }).session(session);
  return result.deletedCount;
};

export const cleanupPendingMealPhotos = async (now = new Date()) => {
  const expires = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const expired = { status: "pending", createdAt: { $lt: expires } };
  const photos = await MealPhoto.find(expired).select("_id").sort({ createdAt: 1 }).limit(100).lean();
  if (!photos.length) return 0;
  return mongoose.connection.transaction(session =>
    removeMealPhotos({ ...expired, _id: { $in: photos.map(photo => photo._id) } }, session));
};

let lifecycleJob = null;

export const startAccountDeletionMediaCron = () => {
  if (!lifecycleJob) {
    const intervalMs = Math.max(
      Number(process.env.ACCOUNT_DELETION_MEDIA_INTERVAL_MS || 5 * 60 * 1000),
      30_000,
    );
    lifecycleJob = createRecurringJob({
      name: "account_deletion_media",
      intervalMs,
      task: async () => {
        try {
          await cleanupPendingMealPhotos();
        } finally {
          await processAccountDeletionMediaJobs();
        }
      },
    });
  }
  return lifecycleJob.start();
};

export const stopAccountDeletionMediaCron = () => {
  const stopped = lifecycleJob?.stop() || Promise.resolve();
  lifecycleJob = null;
  return stopped;
};

export const stopAccountDeletionMediaCronForTests =
  stopAccountDeletionMediaCron;
