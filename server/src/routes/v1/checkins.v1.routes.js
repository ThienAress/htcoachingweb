import {
  checkinCreateRequest, checkinHistoryQuery, checkinOptionsQuery, checkinParams, checkinUpdateRequest,
} from "@htcoaching/contracts";
import { isAppCheckinEnabled } from "../../config/appCheckin.js";
import { capabilities, create, edit, history, options, remove } from "../../controllers/v1/checkins.v1.controller.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { resolveTrainerAccess } from "../../services/trainerAccess.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const paramsError = {
  success: false, code: "CHECKIN_ID_INVALID",
  message: "Không tìm thấy buổi tập. Vui lòng tải lại lịch sử.",
};

const coachInput = ({ adminOnly = false, ...schemas } = {}) => {
  const validate = validateV1({ paramsError, ...schemas });
  return async (req, res, next) => {
    const deny = (code, message) => sendApiError(res, { status: 403, code }, req.v1Operation, {
      fallbackMessage: message,
    });
    const access = await resolveTrainerAccess(req.user);
    if (!access) return deny("TRAINER_ACCESS_REQUIRED", "Bạn chưa có quyền truy cập khu Huấn luyện viên.");
    if (!isAppCheckinEnabled(req.user)) {
      return deny("APP_CHECKIN_DISABLED", "Check-in trên app chưa bật cho tài khoản của bạn. Hãy tiếp tục dùng bản web.");
    }
    if (adminOnly) {
      if (!access.isAdmin) return deny("FORBIDDEN", "Chỉ quản trị viên được xóa check-in.");
      const ageMs = Date.now() - req.authTime * 1000;
      if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 5 * 60_000) {
        return deny("REAUTH_REQUIRED", "Hãy xác thực lại tài khoản để xóa và hoàn buổi tập cho khách.");
      }
    }
    return validate(req, res, next);
  };
};

export const registerCheckinRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/coach-capabilities", auth: "bearer", operation: "coach.capabilities",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), handler: capabilities,
  });
  defineRoute(router, {
    method: "get", path: "/orders/checkin-options", auth: "bearer", operation: "order.checkin_options",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ query: checkinOptionsQuery }), handler: options,
  });
  defineRoute(router, {
    method: "get", path: "/check-ins", auth: "bearer", operation: "checkin.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ query: checkinHistoryQuery }), handler: history,
  });
  defineRoute(router, {
    method: "post", path: "/check-ins", auth: "bearer", operation: "checkin.create",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: coachInput({ body: checkinCreateRequest }), handler: create,
  });
  defineRoute(router, {
    method: "put", path: "/check-ins/:id", auth: "bearer", operation: "checkin.update",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: coachInput({ params: checkinParams, body: checkinUpdateRequest }), handler: edit,
  });
  defineRoute(router, {
    method: "delete", path: "/check-ins/:id", auth: "bearer", operation: "checkin.delete",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: coachInput({ params: checkinParams, adminOnly: true }), handler: remove,
  });
};
