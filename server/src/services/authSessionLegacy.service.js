import mongoose from "mongoose";

import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";

export const readLegacyUser = (userId) =>
  User.findById(userId).select("+refreshToken +refreshSession");

export const revokeLegacyVerifier = async (userId) => {
  const result = await User.updateOne(
    { _id: userId, refreshSession: { $exists: false } },
    { $set: { refreshToken: null } },
  );
  return result.modifiedCount === 1;
};

export const revokeLegacyFamily = async (userId, familyId, reason, options = {}) => {
  const revokedAt = new Date();
  return User.updateOne(
    {
      _id: userId,
      "refreshSession.familyId": familyId,
      "refreshSession.revokedAt": null,
    },
    {
      $set: {
        refreshToken: null,
        "refreshSession.revokedAt": revokedAt,
        "refreshSession.revokeReason": reason,
      },
    },
    options,
  );
};

// Chỉ chuyển đổi khi bản ghi cũ vẫn là phiên vừa xác thực. Giao dịch
// giúp lần refresh/logout đồng thời luôn thấy một trong hai nơi lưu.
export const migrateLegacySession = async (user, record) => {
  const filter = {
    _id: user._id,
    refreshToken: user.refreshToken,
    "refreshSession.familyId": record.familyId,
    "refreshSession.currentJti": user.refreshSession.currentJti,
    "refreshSession.revokedAt": null,
    "refreshSession.expiresAt": { $gt: new Date(), $eq: record.absoluteExpiresAt },
  };
  const clear = { $unset: { refreshSession: 1 }, $set: { refreshToken: null } };
  let claimed = false;
  try {
    return await mongoose.connection.transaction(async (session) => {
      claimed = false;
      const updatedUser = await User.findOneAndUpdate(filter, clear, {
        session,
        returnDocument: "after",
        runValidators: true,
      });
      if (!updatedUser) return null;
      claimed = true;
      const [created] = await AuthSession.create([record], { session });
      return { user: updatedUser, session: created };
    });
  } catch (error) {
    if (!claimed) throw error;
    // Nếu MongoDB hủy giao dịch vì lỗi tạo phiên, loại bỏ đúng verifier
    // vừa thắng CAS để trình duyệt phải đăng nhập lại.
    await User.updateOne(filter, clear);
    return { failed: true };
  }
};
