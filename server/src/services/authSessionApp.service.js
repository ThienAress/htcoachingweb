import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import { APP_AUDIENCE, APP_CLIENT_TYPES } from "../config/authAudiences.js";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";
import { incrementMetric } from "../observability/metrics.js";
import {
  ACCESS_TOKEN_MAX_AGE_MS, AuthSessionError, isAuthSessionError,
  nextRefresh, readRefreshSession, rotateStoredSession,
} from "./authSession.service.js";
import { activeSessions, enforceSessionLimit, revocation, revokeSessionAndDevice } from "./authSessionDevices.service.js";
import { resolveReauthenticationUser } from "./authIdentity.service.js";
import { authUserDto } from "./authUser.service.js";
import { revokePushDevices } from "./pushDevice.service.js";
import { resolveTrainerAccess } from "./trainerAccess.service.js";

const DAY = 86400000;
const duration = {
  user: { idle: 30, absolute: 90 },
  trainer: { idle: 14, absolute: 30 },
  admin: { idle: 7, absolute: 14 },
};

const limits = async (user, session, now, reason) => {
  if (!Object.hasOwn(duration, user.role)) throw new AuthSessionError();
  const subscribed = user.role === "user" && await resolveTrainerAccess({ id: user._id, role: user.role }, { now });
  const days = subscribed ? duration.trainer : duration[user.role];
  const roleCap = session.createdAt.getTime() + days.absolute * DAY;
  const absolute = Math.min(session.absoluteExpiresAt?.getTime() ?? roleCap, roleCap);
  const absoluteExpiresAt = new Date(absolute);
  let idleExpiresAt = new Date(Math.min(absolute, now.getTime() + days.idle * DAY));
  if (reason === "background") idleExpiresAt = session.idleExpiresAt;
  if (subscribed && session.lastUsedAt) {
    // Lúc chuyển từ phiên khách 90 ngày, lastUsedAt có thể là lượt chạy nền.
    // Trong 30 ngày đầu, mốc idle của khách cho biết lần tương tác gần nhất.
    const lastInteraction = session.absoluteExpiresAt.getTime() > roleCap
      ? session.idleExpiresAt.getTime() - duration.user.idle * DAY
      : session.lastUsedAt.getTime();
    const deadline = lastInteraction + days.idle * DAY;
    if (reason === "background" || deadline <= now.getTime()) {
      idleExpiresAt = new Date(Math.min(session.idleExpiresAt.getTime(), deadline, absolute));
    }
  }
  return { absoluteExpiresAt, idleExpiresAt };
};

const cleanLabel = (value) => {
  if (typeof value !== "string") return null;
  const clean = value.normalize("NFC").replace(/[^\p{L}\p{N} ·()\-]/gu, "").replace(/ +/g, " ");
  // Giữ giới hạn theo cả độ dài chuỗi mà schema kiểm tra và biên mã Unicode.
  return clean.trim().slice(0, 80).replace(/[\uD800-\uDBFF]$/, "").trim() || null;
};

const issued = (user, session, refreshToken) => {
  const iat = Math.floor(Date.now() / 1000);
  const exp = Math.min(
    iat + ACCESS_TOKEN_MAX_AGE_MS / 1000,
    Math.floor(session.absoluteExpiresAt.getTime() / 1000),
    Math.floor(session.idleExpiresAt.getTime() / 1000),
  );
  const accessToken = jwt.sign({
    id: user._id, sid: String(session._id), role: user.role, iat, exp,
    auth_time: Math.floor(session.createdAt.getTime() / 1000),
  }, process.env.JWT_SECRET, { algorithm: "HS256", audience: APP_AUDIENCE });
  return {
    clientType: session.clientType,
    data: {
      accessToken,
      accessTokenExpiresAt: new Date(exp * 1000).toISOString(),
      refreshToken,
      refreshTokenExpiresAt: new Date(Math.floor(session.absoluteExpiresAt.getTime() / 1000) * 1000).toISOString(),
      user: authUserDto(user),
    },
  };
};

const newAppSession = async (current, { clientType, deviceLabel }, transaction) => {
  const createdAt = new Date();
  const expires = await limits(current, { createdAt }, createdAt, "foreground");
  const familyId = randomUUID();
  const { refreshToken, currentJti, tokenDigest } = nextRefresh(current, familyId, expires.absoluteExpiresAt);
  const [session] = await AuthSession.create([{
    userId: current._id, clientType, deviceLabel: cleanLabel(deviceLabel),
    familyId, currentJti, tokenDigest, createdAt, authenticatedAt: createdAt, lastUsedAt: createdAt, ...expires,
  }], { session: transaction });
  return { session, refreshToken };
};

export const createAppSession = async (user, { clientType, deviceLabel }) => {
  if (!APP_CLIENT_TYPES.includes(clientType)) throw new AuthSessionError();
  const current = await User.findById(user._id).select("_id name avatar role").lean();
  if (!current) throw new AuthSessionError();
  const { session, refreshToken } = await newAppSession(current, { clientType, deviceLabel });
  await enforceSessionLimit(session);
  const result = issued(current, session, refreshToken);
  incrementMetric("auth.app_session_created");
  return result;
};

// Thay một phiên đang hoạt động bằng đúng một phiên mới. Việc thu hồi,
// đối chiếu danh tính và cấp phiên cùng thành công hoặc cùng hoàn tác.
export const replaceAdminSession = async ({ userId, sessionId, profile }) => {
  const result = await mongoose.connection.transaction(async transaction => {
    const old = await AuthSession.findOneAndUpdate(
      { _id: sessionId, ...activeSessions(userId), clientType: { $in: APP_CLIENT_TYPES } },
      revocation("logout"), { session: transaction, returnDocument: "before" },
    ).select("clientType deviceLabel").lean();
    if (!old) {
      throw Object.assign(new Error("Phiên đã hết hạn. Vui lòng đăng nhập lại."), {
        status: 401, code: "SESSION_INVALID", expose: true,
      });
    }
    const user = await resolveReauthenticationUser(userId, profile, transaction);
    if (user.role !== "admin") {
      throw Object.assign(new Error("Tài khoản không còn quyền quản trị."), {
        status: 403, code: "FORBIDDEN", expose: true,
      });
    }
    await revokePushDevices({ userId, authSessionId: sessionId, session: transaction });
    const { session, refreshToken } = await newAppSession(user, old, transaction);
    return issued(user, session, refreshToken);
  });
  incrementMetric("auth.app_session_created");
  return result;
};

export const refreshAppSession = async (refreshToken, reason = "foreground") => {
  try {
    const found = await readRefreshSession(refreshToken);
    if (!found.session) throw new AuthSessionError();
    if (!APP_CLIENT_TYPES.includes(found.session.clientType)) throw new AuthSessionError("WRONG_CLIENT");
    const next = await rotateStoredSession(refreshToken, found,
      (user, session, now) => limits(user, session, now, reason));
    const result = issued(next.user, next.session, next.refreshToken);
    incrementMetric("auth.app_refresh_succeeded");
    return result;
  } catch (error) {
    if (!isAuthSessionError(error)) throw error;
    incrementMetric("auth.app_refresh_rejected");
    throw Object.assign(new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."), {
      status: error.code === "WRONG_CLIENT" ? 403 : 401, code: "REFRESH_INVALID", expose: true,
    });
  }
};

export const logoutAppSession = async (userId, sessionId) => {
  await revokeSessionAndDevice({
    _id: sessionId, userId, clientType: { $in: APP_CLIENT_TYPES }, revokedAt: null,
  }, "logout");
};
