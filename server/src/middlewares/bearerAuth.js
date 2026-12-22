import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import { APP_AUDIENCE, APP_CLIENT_TYPES } from "../config/authAudiences.js";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";
import { incrementMetric } from "../observability/metrics.js";
import { activeSessions } from "../services/authSessionDevices.service.js";
import { protect } from "./auth.middleware.js";
import { ensureCsrfCookie } from "./csrf.js";

const readBearer = (req) => {
  const header = req.get("authorization");
  if (!header || header.length > 4096) return null;
  return /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header)?.[1];
};

const rejectBearer = (res) => {
  incrementMetric("auth.bearer_rejected");
  return res.status(401).json({
    success: false, code: "SESSION_INVALID",
    message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
  });
};

export const checkV1Credentials = (req, res, next) => {
  if (req.get("authorization") === undefined) return next();
  if (Object.hasOwn(req.cookies ?? {}, "accessToken") || Object.hasOwn(req.cookies ?? {}, "refreshToken")) {
    return res.status(400).json({
      success: false, code: "AUTH_MIXED_CREDENTIALS",
      message: "Có nhiều cách đăng nhập cùng lúc. Vui lòng đăng nhập lại bằng một cách.",
    });
  }
  if (!readBearer(req)) return rejectBearer(res);
  return next();
};

export const protectBearer = async (req, res, next) => {
  const token = readBearer(req);
  if (!token) return rejectBearer(res);

  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], audience: APP_AUDIENCE });
  } catch {
    return rejectBearer(res);
  }
  const { id, sid, aud, exp, auth_time: authenticatedAt } = claims;
  if (aud !== APP_AUDIENCE || !Number.isSafeInteger(exp) || !Number.isSafeInteger(authenticatedAt) ||
      !mongoose.isObjectIdOrHexString(id) || !mongoose.isObjectIdOrHexString(sid)) {
    return rejectBearer(res);
  }

  const session = await AuthSession.findOne({
    _id: sid, ...activeSessions(id), clientType: { $in: APP_CLIENT_TYPES },
  }).select("_id clientType createdAt").lean();
  if (!session || Math.floor(session.createdAt.getTime() / 1000) !== authenticatedAt) {
    return rejectBearer(res);
  }
  const user = await User.findById(id).select("_id role").lean();
  if (!user) return rejectBearer(res);

  req.user = { id: user._id, role: user.role };
  req.authSessionId = String(session._id);
  req.authTime = authenticatedAt;
  req.authKind = "bearer";
  req.authPlatform = session.clientType;
  return next();
};

export const protectCookieOrBearer = (req, res, next) => {
  if (req.get("authorization") !== undefined) return protectBearer(req, res, next);
  ensureCsrfCookie(req, res, () => protect(req, res, next));
};
