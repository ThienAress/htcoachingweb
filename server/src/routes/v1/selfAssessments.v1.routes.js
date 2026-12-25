import { selfAssessmentDraftRequest, selfAssessmentParams, selfAssessmentQuery } from "@htcoaching/contracts";
import { list, read, saveDraft, submit } from "../../controllers/v1/selfAssessments.v1.controller.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const reading = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const writing = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1WriteLimiter };
const paramsError = {
  success: false, code: "INVALID_SELF_ASSESSMENT_LINK", message: "Bản đánh giá không hợp lệ. Vui lòng tải lại.",
};

/** Dữ liệu sức khỏe tự nhập: chỉ chủ tài khoản đọc và ghi, không có đường cho HLV hay quản trị viên. */
export function registerSelfAssessmentRoutes(router) {
  defineRoute(router, {
    ...reading, method: "get", path: "/self-assessments", operation: "self_assessment.list",
    validate: platformInput({ query: selfAssessmentQuery }), handler: list,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/self-assessments/me", operation: "self_assessment.read",
    validate: platformInput(), handler: read,
  });
  defineRoute(router, {
    ...writing, method: "put", path: "/self-assessments/me/draft", operation: "self_assessment.draft",
    validate: platformInput({ body: selfAssessmentDraftRequest }), handler: saveDraft,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/self-assessments/:id/submit", operation: "self_assessment.submit",
    validate: platformInput({ params: selfAssessmentParams, paramsError }), handler: submit,
  });
}
