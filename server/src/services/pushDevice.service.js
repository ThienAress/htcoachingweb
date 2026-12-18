import mongoose from "mongoose";
import AuthSession from "../models/AuthSession.js";
import PushDevice from "../models/PushDevice.js";
import { activeSessions } from "./authSessionDevices.service.js";

export const registerPushDevice = async ({ userId, authSessionId, platform, expoPushToken }) => {
  const register = () => mongoose.connection.transaction(async session => {
    const now = new Date();
    const current = await AuthSession.updateOne(
      { _id: authSessionId, ...activeSessions(userId, now), clientType: platform },
      { $set: { lastUsedAt: now } }, { session },
    );
    if (!current.matchedCount) {
      throw Object.assign(new Error("Phiên không còn hiệu lực."), { status: 401, code: "SESSION_INVALID" });
    }
    // Bỏ mã cũ của phiên trước khi chuyển mã mới từ tài khoản khác.
    await PushDevice.deleteMany({ authSessionId, expoPushToken: { $ne: expoPushToken } }, { session });
    await PushDevice.updateOne(
      { expoPushToken },
      { $set: { authSessionId, userId, platform, enabled: true, lastSeenAt: now } },
      { upsert: true, session, runValidators: true },
    );
    return { enabled: true };
  });
  try {
    return await register();
  } catch (error) {
    if (error.code !== 11000) throw error;
    return register();
  }
};

export const revokePushDevices = async ({ userId, authSessionId, session = null }) => {
  const filter = authSessionId ? { userId, authSessionId } : { userId };
  const removed = await PushDevice.deleteMany(filter, { session });
  return removed.deletedCount;
};
