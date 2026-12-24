import express from "express";
import { getMe } from "../../controllers/v1/me.controller.js";
import { isErrorCode } from "../../utils/errorMessages.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { registerAuthRoutes } from "./auth.v1.routes.js";
import { registerPushDeviceRoutes } from "./pushDevices.v1.routes.js";
import { registerMealPhotoRoutes } from "./mealPhotos.v1.routes.js";
import { registerMealScanRoutes } from "./mealScans.v1.routes.js";
import { registerMealRoutes } from "./meals.v1.routes.js";
import { registerJournalRoutes } from "./journal.v1.routes.js";
import { registerProgressRoutes } from "./progress.v1.routes.js";
import { registerWorkoutRoutes } from "./workouts.v1.routes.js";
import { registerNutritionRoutes } from "./nutrition.v1.routes.js";
import { registerAssistantRoutes } from "./assistant.v1.routes.js";
import { registerCustomerRoutes } from "./customer.v1.routes.js";
import { registerCheckinRoutes } from "./checkins.v1.routes.js";
import { registerCoachClientRoutes } from "./coachClients.v1.routes.js";
import { registerCoachPlanRoutes } from "./coachWorkoutPlans.v1.routes.js";
import { registerCoachGoalRoutes } from "./coachGoals.v1.routes.js";
import { registerCoachAssessmentRoutes } from "./coachBodyAssessments.v1.routes.js";
import { registerCoachOnlineWorkoutRoutes } from "./coachOnlineWorkouts.v1.routes.js";
import { registerCoachPackageRoutes } from "./coachPackages.v1.routes.js";
import { registerCoachMealRoutes } from "./coachMeals.v1.routes.js";
import { registerContractRoutes } from "./contracts.v1.routes.js";
import { registerOnlineWorkoutRoutes } from "./onlineWorkouts.v1.routes.js";
import { registerPracticeCenterRoutes } from "./practiceCenter.v1.routes.js";
import { registerF1CustomerRoutes } from "./f1Customers.v1.routes.js";
import { registerSelfAssessmentRoutes } from "./selfAssessments.v1.routes.js";
import { registerAccountRoutes } from "./account.v1.routes.js";
import { assertV1RoutePolicies, defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

export { assertV1RoutePolicies };

export const createV1Router = (options = {}) => {
  const router = express.Router();
  registerAuthRoutes(router, options);
  registerCustomerRoutes(router);
  registerAssistantRoutes(router);
  registerNutritionRoutes(router);
  registerWorkoutRoutes(router);
  registerCheckinRoutes(router);
  registerCoachMealRoutes(router);
  registerCoachClientRoutes(router);
  registerCoachPlanRoutes(router);
  registerCoachGoalRoutes(router);
  registerCoachAssessmentRoutes(router);
  registerCoachOnlineWorkoutRoutes(router);
  registerCoachPackageRoutes(router);
  registerContractRoutes(router);
  registerPracticeCenterRoutes(router);
  registerF1CustomerRoutes(router);
  registerOnlineWorkoutRoutes(router);
  registerSelfAssessmentRoutes(router);
  registerMealRoutes(router);
  registerJournalRoutes(router);
  registerProgressRoutes(router);
  registerMealPhotoRoutes(router);
  registerMealScanRoutes(router);
  registerPushDeviceRoutes(router);
  registerAccountRoutes(router, options);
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
  if (error.status === 415) {
    return res.status(415).json({
      success: false, code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Định dạng dữ liệu chưa được hỗ trợ. Vui lòng kiểm tra lại rồi thử lại.",
    });
  }
  if (error.status >= 400 && error.status < 500) {
    const known = error.expose === true && isErrorCode(error.code) && !error.type;
    return sendApiError(res, known ? error : { status: error.status }, "v1.rejected");
  }
  return sendApiError(res, new Error("V1 request failed"), "v1.request_failed");
};
