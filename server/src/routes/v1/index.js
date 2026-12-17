import express from "express";
import { getMe } from "../../controllers/v1/me.controller.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { registerAuthRoutes } from "./auth.v1.routes.js";
import { assertV1RoutePolicies, defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

export { assertV1RoutePolicies };

export const createV1Router = (options = {}) => {
  const router = express.Router();
  registerAuthRoutes(router, options);
  defineRoute(router, {
    method: "get", path: "/me", auth: "cookie|bearer",
    operation: "me.read", validate: validateV1(), handler: getMe,
  });
  assertV1RoutePolicies(router);
  return router;
};

export const v1Router = createV1Router();

export const v1NotFound = (_req, res) => res.status(404).json({
  success: false, code: "NOT_FOUND", message: "Không tìm thấy nội dung bạn cần.",
});

export const v1ErrorHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  // Không chuyển chi tiết từ trình phân tích JSON, dịch vụ ngoài hoặc MongoDB vào log.
  if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
    return sendApiError(res, { status: error.status }, "v1.invalid_request");
  }
  if (error.expose === true && error.status >= 400 && error.status < 500) {
    return sendApiError(res, error, "v1.rejected");
  }
  return sendApiError(res, new Error("V1 request failed"), "v1.request_failed");
};
