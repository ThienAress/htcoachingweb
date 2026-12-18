import crypto from "node:crypto";
import mongoose from "mongoose";

import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";
import PushDevice from "../models/PushDevice.js";
import { incrementMetric } from "../observability/metrics.js";
import { safeLog } from "../utils/safeLogger.js";
import { revokeLegacyFamily } from "./authSessionLegacy.service.js";

export const activeSessions = (userId, now = new Date()) => ({
  userId,
  revokedAt: null,
  absoluteExpiresAt: { $gt: now },
  idleExpiresAt: { $gt: now },
});

export const revocation = (reason) => ({
  $set: {
    revokedAt: new Date(),
    revokeReason: reason,
    // Xóa verifier cũ, giữ định dạng bắt buộc của trường digest.
    tokenDigest: crypto.randomBytes(32).toString("hex"),
  },
});

export const revokeSessionAndDevice = (filter, reason) =>
  mongoose.connection.transaction(async session => {
    const current = await AuthSession.findOne(filter).select("_id userId").session(session).lean();
    if (!current) return false;
    const revoked = await AuthSession.updateOne({ _id: current._id }, revocation(reason), { session });
    if (!revoked.modifiedCount) return false;
    await PushDevice.deleteMany({ userId: current.userId, authSessionId: current._id }, { session });
    return true;
  });

const MAX_ACTIVE_SESSIONS = 10;

export const enforceSessionLimit = async (session) => {
  const active = activeSessions(session.userId);
  // Cùng thứ tự cho mọi lượt đăng nhập đồng thời, kể cả khi trùng mili giây.
  const excess = await AuthSession.find(active)
    .sort({ lastUsedAt: -1, _id: -1 })
    .skip(MAX_ACTIVE_SESSIONS)
    .select("_id")
    .lean();
  if (excess.length) {
    const ids = { $in: excess.map(({ _id }) => _id), $ne: session._id };
    await mongoose.connection.transaction(async transaction => {
      await AuthSession.updateMany(
        { ...active, _id: ids },
        revocation("session_limit"),
        { session: transaction },
      );
      await PushDevice.deleteMany({ userId: session.userId, authSessionId: ids }, { session: transaction });
    });
  }
};

const reportRevocations = (scope, count) => {
  safeLog.security("auth.sessions_revoked", { scope, count });
  incrementMetric("auth.sessions_revoked", count);
};

export const listSessions = async (userId, currentId) => {
  const sessions = await AuthSession.find(activeSessions(userId))
    .select("_id clientType deviceLabel createdAt lastUsedAt")
    .sort({ lastUsedAt: -1, _id: -1 })
    .limit(20)
    .lean();
  return sessions.map(({ _id, clientType, deviceLabel, createdAt, lastUsedAt }) => ({
    id: String(_id),
    clientType,
    deviceLabel: deviceLabel ?? null,
    createdAt,
    lastUsedAt,
    current: String(_id) === currentId,
  }));
};

export const revokeDevice = async (userId, currentId, id) => {
  if (id.toLowerCase() === currentId) {
    throw Object.assign(new Error("Hãy dùng nút Đăng xuất để thoát thiết bị này."), {
      status: 409, code: "CURRENT_SESSION_REVOKE_FORBIDDEN", expose: true,
    });
  }
  const revoked = await revokeSessionAndDevice({ ...activeSessions(userId), _id: id }, "logout_others");
  if (!revoked) {
    throw Object.assign(new Error("Không tìm thấy phiên đăng nhập. Vui lòng tải lại danh sách."), {
      status: 404, code: "SESSION_NOT_FOUND", expose: true,
    });
  }
  reportRevocations("one", 1);
};

export const revokeOtherDevices = async (userId, currentId) => {
  if (!currentId) {
    throw Object.assign(new Error("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."), {
      status: 401, code: "SESSION_INVALID", expose: true,
    });
  }

  // Cùng một giao dịch với kho phiên cũ để tránh bỏ sót lượt chuyển đổi đồng thời.
  const count = await mongoose.connection.transaction(async (session) => {
    const now = new Date();
    const user = await User.findById(userId)
      .select("refreshSession.familyId refreshSession.expiresAt")
      .session(session)
      .lean();
    const legacy = user?.refreshSession;
    let legacyCount = 0;
    if (legacy?.familyId) {
      const result = await revokeLegacyFamily(userId, legacy.familyId, "logout", { session });
      if (legacy.expiresAt > now) legacyCount = result.modifiedCount;
    }
    const others = await AuthSession.updateMany(
      { ...activeSessions(userId, now), _id: { $ne: currentId } },
      revocation("logout_others"),
      { session },
    );
    await PushDevice.deleteMany({ userId, authSessionId: { $ne: currentId } }, { session });
    return others.modifiedCount + legacyCount;
  });
  reportRevocations("others", count);
  return count;
};
