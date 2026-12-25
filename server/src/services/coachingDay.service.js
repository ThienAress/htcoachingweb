import mongoose from "mongoose";
import { isTodayPlatformEnabled } from "../config/todayPlatform.js";
import CoachingDay from "../models/CoachingDay.js";
import { enqueueAccountDeletionMedia } from "./accountDeletionMedia.service.js";
import { deleteCoachingCommentsForTargets } from "./coachingCommentPrivacy.service.js";
import { collectCoachingMediaDeletionInventory } from "./coachingPrivateMedia.service.js";

/** Xóa một ngày Coach Online cùng video và nhận xét của ngày đó. Trả về null khi không có gì để xóa. */
export async function removeCoachingDay(filter) {
  const withComments = isTodayPlatformEnabled();
  const session = await mongoose.startSession();
  try {
    let deleted = null;
    await session.withTransaction(async () => {
      deleted = await CoachingDay.findOneAndDelete(filter).session(session);
      if (!deleted) return;
      const { assets, unsupported } = collectCoachingMediaDeletionInventory(deleted);
      if (unsupported.length > 0) {
        throw Object.assign(
          new Error("Cần xác minh nguồn video trước khi xóa giáo án"),
          { status: 409, code: "COACHING_MEDIA_OWNERSHIP_REQUIRED" },
        );
      }
      await enqueueAccountDeletionMedia({ targetUserId: deleted.userId, assets, session });
      if (withComments) {
        await deleteCoachingCommentsForTargets({
          targets: [{ targetType: "coaching_day", targetId: deleted._id }], session,
        });
      }
    });
    return deleted;
  } finally {
    await session.endSession();
  }
}
