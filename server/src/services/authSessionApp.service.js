import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import { APP_AUDIENCE, APP_CLIENT_TYPES } from "../config/authAudiences.js";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";
import { incrementMetric } from "../observability/metrics.js";
import {
  ACCESS_TOKEN_MAX_AGE_MS, AuthSessionError, isAuthSessionError,
  nextRefresh, readRefreshSession, rotateStoredSession,
} from "./authSession.service.js";
import { enforceSessionLimit, revokeSessionAndDevice } from "./authSessionDevices.service.js";
import { authUserDto } from "./authUser.service.js";

const DAY = 86400000;
const duration = {
  user: { idle: 30, absolute: 90 },
  trainer: { idle: 14, absolute: 30 },
  admin: { idle: 7, absolute: 14 },
};

const limits = (user, session, now, reason) => {
  if (!Object.hasOwn(duration, user.role)) throw new AuthSessionError();
  const days = duration[user.role];
  const roleCap = session.createdAt.getTime() + days.absolute * DAY;
  const absolute = Math.min(session.absoluteExpiresAt?.getTime() ?? roleCap, roleCap);
  const absoluteExpiresAt = new Date(absolute);
  const idleExpiresAt = reason === "background"
    ? session.idleExpiresAt
    : new Date(Math.min(absoluteExpiresAt.getTime(), now.getTime() + days.idle * DAY));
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
  const exp = iat + ACCESS_TOKEN_MAX_AGE_MS / 1000;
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

export const createAppSession = async (user, { clientType, deviceLabel }) => {
  if (!APP_CLIENT_TYPES.includes(clientType)) throw new AuthSessionError();
  const current = await User.findById(user._id).select("_id name avatar role").lean();
  if (!current) throw new AuthSessionError();
  const createdAt = new Date();
  const expires = limits(current, { createdAt }, createdAt, "foreground");
  const familyId = randomUUID();
  const { refreshToken, currentJti, tokenDigest } = nextRefresh(current, familyId, expires.absoluteExpiresAt);
  const session = await AuthSession.create({
    userId: current._id, clientType, deviceLabel: cleanLabel(deviceLabel),
    familyId, currentJti, tokenDigest, createdAt, authenticatedAt: createdAt, lastUsedAt: createdAt, ...expires,
  });
  await enforceSessionLimit(session);
  const result = issued(current, session, refreshToken);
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
