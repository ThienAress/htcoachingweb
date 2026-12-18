import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { WEB_AUDIENCE } from "../config/authAudiences.js";
import AuthSession from "../models/AuthSession.js";
import { activeSessions } from "../services/authSessionDevices.service.js";
import { incrementMetric } from "../observability/metrics.js";
import User from "../models/User.js";
import TrainerSubscription from "../models/TrainerSubscription.js";
import { safeLog } from "../utils/safeLogger.js";

const AUTH_REQUIRED_MESSAGE = "Bạn cần đăng nhập để tiếp tục.";

export const resolveAccessUser = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  if (!mongoose.isObjectIdOrHexString(decoded.id)) throw new Error("SESSION_INVALID");
  const hasAudience = Object.hasOwn(decoded, "aud");
  if (hasAudience && decoded.aud !== WEB_AUDIENCE) throw new Error("SESSION_INVALID");

  const hasSession = Object.hasOwn(decoded, "sid");
  if (hasSession) {
    if (!mongoose.isObjectIdOrHexString(decoded.sid)) throw new Error("SESSION_INVALID");
    const active = await AuthSession.findOne({
      _id: decoded.sid,
      clientType: "web",
      ...activeSessions(decoded.id),
    }).select("_id").lean();
    if (!active) throw new Error("SESSION_INVALID");
  }

  const user = await User.findById(decoded.id).select("_id role");
  if (!user) return null;
  if (!hasAudience) incrementMetric("auth.access_web_without_aud");
  if (!hasSession) {
    // Giai đoạn Contract sẽ bắt buộc sid sau khi các access token cũ hết hạn.
    incrementMetric("auth.access_without_session");
  }
  return { id: user._id, role: user.role, sessionId: hasSession ? decoded.sid.toLowerCase() : null };
};

export const protect = async (req, res, next) => {
  const token = req.cookies.accessToken;

  if (!token) {
    return res.status(401).json({ success: false, code: "AUTH_REQUIRED", message: AUTH_REQUIRED_MESSAGE });
  }
  try {
    const user = await resolveAccessUser(token);
    if (!user) {
      return res
        .status(401)
        .json({ success: false, code: "ACCOUNT_NOT_FOUND", message: "Tài khoản không tồn tại hoặc đã bị xóa. Vui lòng đăng nhập lại." });
    }
    req.user = { id: user.id, role: user.role };
    req.authSessionId = user.sessionId;

    next();
  } catch (err) {
    return res
      .status(401)
      .json({ success: false, code: "SESSION_INVALID", message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." });
  }
};

// ✅ Check admin
export const requireRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, code: "AUTH_REQUIRED", message: AUTH_REQUIRED_MESSAGE });
    }
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ success: false, code: "FORBIDDEN", message: "Bạn không có quyền thực hiện thao tác này." });
    }
    next();
  };

// ✅ Check trainer access (Admin, Trainer cứng, hoặc User có subscription active)
export const requireTrainerAccess = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, code: "AUTH_REQUIRED", message: AUTH_REQUIRED_MESSAGE });
  }

  const { id, role } = req.user;

  // Nếu là admin hoặc trainer (legacy)
  if (role === "admin" || role === "trainer") {
    req.isAdmin = role === "admin";
    req.isTrainer = true;
    return next();
  }

  // Kiểm tra gói đăng ký
  try {
    const activeSub = await TrainerSubscription.findOne({
      userId: id,
      isActive: true,
      endDate: { $gt: new Date() },
    });

    if (activeSub) {
      req.trainerSubscription = activeSub;
      req.isAdmin = false;
      req.isTrainer = true;
      return next();
    }

    return res.status(403).json({ success: false, code: "TRAINER_ACCESS_REQUIRED", message: "Bạn chưa có quyền truy cập khu Huấn luyện viên." });
  } catch (err) {
    safeLog.error("requireTrainerAccess", err);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Hệ thống đang bận. Bạn vui lòng thử lại sau ít phút." });
  }
};
