import {
  f1AssessmentRequest, f1CustomerRequest, f1IntakeDraftRequest, f1IntakeRequest, f1PhaseReviewParams, f1PhaseReviewRequest, f1PhotoParams,
  f1PlanModeRequest, f1PredictionRequest, f1ReportRequest, f1StageDesignRequest, f1StageGoalsRequest, f1StagePhotoParams, f1StagePhotosParams,
  f1StagePhotoUrlParams, f1StageProjectionRequest, f1StageSuggestionQuery, f1TestPermissionRequest, workoutParams,
} from "@htcoaching/contracts";
import multer from "multer";
import {
  create, list, listDeleted, read, readIntake, remove, restore, reviewTestPermission, saveIntake, submitIntake,
} from "../../controllers/v1/f1Customers.v1.controller.js";
import { readAssessment, writeAssessment } from "../../controllers/v1/f1Assessments.v1.controller.js";
import { deletePhaseReview, readPhaseReviews, savePhaseReview, saveStageGoals } from "../../controllers/v1/f1PhaseReviews.v1.controller.js";
import { deletePhoto, listPhotos, readPhoto, savePhoto } from "../../controllers/v1/f1Photos.v1.controller.js";
import { createPrediction, readPrediction } from "../../controllers/v1/f1Predictions.v1.controller.js";
import { createReport, readReport } from "../../controllers/v1/f1Reports.v1.controller.js";
import { readSummary } from "../../controllers/v1/f1Summary.v1.controller.js";
import {
  readStageDesign, readStageSuggestion, savePlanMode, saveStageDesign,
} from "../../controllers/v1/f1StageDesigns.v1.controller.js";
import { createStageProjection, readStagePhoto, readStagePhotos, saveStagePhoto } from "../../controllers/v1/f1StagePhotos.v1.controller.js";
import {
  f1PhotoUploadLimiter, f1PlanGenerationLimiter, f1StageProjectionLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
} from "../../middlewares/rateLimit.js";
import { hasF1Entitlement } from "../../services/f1Access.service.js";
import { MAX_MEAL_PHOTO_BYTES } from "../../services/mealPhoto.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

/** Khu khách F1: ngoài cổng chung của HLV còn cần gói có mở khu này, kiểm lại ở từng lần gọi. */
function f1Input(schemas) {
  const coach = coachInput(schemas);
  return async (req, res, next) => {
    let allowed = false;
    await coach(req, res, error => {
      if (error) throw error;
      allowed = true;
    });
    if (!allowed) return undefined;
    if (await hasF1Entitlement(req.user)) return next();
    return sendApiError(res, { status: 403, code: "TRAINER_ENTITLEMENT_REQUIRED" }, req.v1Operation, {
      fallbackMessage: "Khu khách F1 chưa mở cho tài khoản của bạn.",
    });
  };
}

const readFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEAL_PHOTO_BYTES, files: 1, fields: 0, parts: 2 },
}).single("photo");
const photoInput = f1Input({ params: f1PhotoParams });
/** Chỉ đọc tệp sau khi đã kiểm quyền. Tệp quá lớn hoặc sai cách gửi thì để trống, dịch vụ trả lỗi ảnh chưa hợp lệ. */
const photoUpload = checkInput => (req, res, next) => checkInput(req, res, () => readFile(req, res, error => {
  req.photo = error ? undefined : req.file?.buffer;
  next();
}));

const view = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const write = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1WriteLimiter };
/** Tạo dự đoán, phân tích và tính lại các giai đoạn: web cũng siết riêng các thao tác này. */
const generate = { ...write, userLimiter: [v1WriteLimiter, f1PlanGenerationLimiter] };

export function registerF1CustomerRoutes(router) {
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers", operation: "f1_customer.list", validate: f1Input(), handler: list,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/f1-customers", operation: "f1_customer.create",
    validate: f1Input({ body: f1CustomerRequest }), handler: create,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/deleted-f1-customers", operation: "f1_customer.deleted",
    validate: f1Input(), handler: listDeleted,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id", operation: "f1_customer.detail",
    validate: f1Input({ params: workoutParams }), handler: read,
  });
  defineRoute(router, {
    ...write, method: "delete", path: "/f1-customers/:id", operation: "f1_customer.delete",
    validate: f1Input({ params: workoutParams }), handler: remove,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/f1-customers/:id/restore", operation: "f1_customer.restore",
    validate: f1Input({ params: workoutParams }), handler: restore,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/intake", operation: "f1_customer.intake",
    validate: f1Input({ params: workoutParams }), handler: readIntake,
  });
  defineRoute(router, {
    ...write, method: "patch", path: "/f1-customers/:id/intake", operation: "f1_customer.save_intake",
    validate: f1Input({ params: workoutParams, body: f1IntakeDraftRequest }), handler: saveIntake,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/f1-customers/:id/intake/submit", operation: "f1_customer.submit_intake",
    validate: f1Input({ params: workoutParams, body: f1IntakeRequest }), handler: submitIntake,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/test-permission", operation: "f1_customer.test_permission",
    validate: f1Input({ params: workoutParams, body: f1TestPermissionRequest }), handler: reviewTestPermission,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/assessment", operation: "f1_customer.assessment",
    validate: f1Input({ params: workoutParams }), handler: readAssessment,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/assessment", operation: "f1_customer.save_assessment",
    validate: f1Input({ params: workoutParams, body: f1AssessmentRequest }), handler: writeAssessment,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/summary", operation: "f1_customer.summary",
    validate: f1Input({ params: workoutParams }), handler: readSummary,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/phase-reviews", operation: "f1_customer.phase_reviews",
    validate: f1Input({ params: workoutParams }), handler: readPhaseReviews,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/phase-reviews/:stage", operation: "f1_customer.save_phase_review",
    validate: f1Input({ params: f1PhaseReviewParams, body: f1PhaseReviewRequest }), handler: savePhaseReview,
  });
  defineRoute(router, {
    ...generate, method: "delete", path: "/f1-customers/:id/phase-reviews/:stage", operation: "f1_customer.delete_phase_review",
    validate: f1Input({ params: f1PhaseReviewParams }), handler: deletePhaseReview,
  });
  defineRoute(router, {
    ...generate, method: "put", path: "/f1-customers/:id/phase-reviews/:stage/goals", operation: "f1_customer.save_stage_goals",
    validate: f1Input({ params: f1PhaseReviewParams, body: f1StageGoalsRequest }), handler: saveStageGoals,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/photos", operation: "f1_customer.photos",
    validate: f1Input({ params: workoutParams }), handler: listPhotos,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/photos/:view", operation: "f1_customer.save_photo",
    userLimiter: [v1WriteLimiter, f1PhotoUploadLimiter], validate: photoUpload(photoInput), handler: savePhoto,
  });
  defineRoute(router, {
    ...write, method: "delete", path: "/f1-customers/:id/photos/:view", operation: "f1_customer.delete_photo",
    validate: photoInput, handler: deletePhoto,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/photos/:view/url", operation: "f1_customer.photo",
    validate: photoInput, handler: readPhoto,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/prediction", operation: "f1_customer.prediction",
    validate: f1Input({ params: workoutParams }), handler: readPrediction,
  });
  defineRoute(router, {
    ...generate, method: "post", path: "/f1-customers/:id/prediction", operation: "f1_customer.create_prediction",
    validate: f1Input({ params: workoutParams, body: f1PredictionRequest }), handler: createPrediction,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/stage-photos/:stage", operation: "f1_customer.stage_photos",
    validate: f1Input({ params: f1StagePhotosParams }), handler: readStagePhotos,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/stage-photos/:stage/:view", operation: "f1_customer.save_stage_photo",
    userLimiter: [v1WriteLimiter, f1PhotoUploadLimiter], validate: photoUpload(f1Input({ params: f1StagePhotoParams })), handler: saveStagePhoto,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/stage-photos/:stage/:photo/url", operation: "f1_customer.stage_photo",
    validate: f1Input({ params: f1StagePhotoUrlParams }), handler: readStagePhoto,
  });
  defineRoute(router, {
    ...write, method: "post", path: "/f1-customers/:id/stage-photos/:stage/projections", operation: "f1_customer.create_stage_projection",
    userLimiter: [v1WriteLimiter, f1StageProjectionLimiter], validate: f1Input({ params: f1StagePhotosParams, body: f1StageProjectionRequest }),
    handler: createStageProjection,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/stage-design", operation: "f1_customer.stage_design",
    validate: f1Input({ params: workoutParams }), handler: readStageDesign,
  });
  defineRoute(router, {
    ...generate, method: "put", path: "/f1-customers/:id/stage-design", operation: "f1_customer.save_stage_design",
    validate: f1Input({ params: workoutParams, body: f1StageDesignRequest }), handler: saveStageDesign,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/stage-design/suggestion", operation: "f1_customer.stage_suggestion",
    validate: f1Input({ params: workoutParams, query: f1StageSuggestionQuery }), handler: readStageSuggestion,
  });
  defineRoute(router, {
    ...write, method: "put", path: "/f1-customers/:id/plan-mode", operation: "f1_customer.switch_plan_mode",
    validate: f1Input({ params: workoutParams, body: f1PlanModeRequest }), handler: savePlanMode,
  });
  defineRoute(router, {
    ...view, method: "get", path: "/f1-customers/:id/report", operation: "f1_customer.report",
    validate: f1Input({ params: workoutParams }), handler: readReport,
  });
  defineRoute(router, {
    ...generate, method: "post", path: "/f1-customers/:id/report", operation: "f1_customer.create_report",
    validate: f1Input({ params: workoutParams, body: f1ReportRequest }), handler: createReport,
  });
}
