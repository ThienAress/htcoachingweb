import {
  coachMealCommentRequest, coachMealParams, coachMealPhotoParams, coachMealQuery, mealPageQuery,
} from "@htcoaching/contracts";
import { isAppCoachMealFeedEnabled } from "../../config/appCoachMealFeed.js";
import { addComment, comments, detail, feed, markRead, photo } from "../../controllers/v1/coachMeals.v1.controller.js";
import {
  v1IpLimiter, v1ReadLimiter,
  coachingCommentMutationLimiter, notificationMutationLimiter,
} from "../../middlewares/rateLimit.js";
import { resolveTrainerAccess } from "../../services/trainerAccess.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const input = schemas => {
  const validate = platformInput({
    ...schemas, paramsError: {
      success: false, code: "INVALID_COACH_MEAL_ID", message: "Vui lòng chọn lại báo cáo hoặc ảnh bữa ăn.",
    },
  });
  return async (req, res, next) => {
    const deny = (code, fallbackMessage) =>
      sendApiError(res, { status: 403, code }, req.v1Operation, { fallbackMessage });
    const access = await resolveTrainerAccess(req.user);
    if (!access) return deny("TRAINER_ACCESS_REQUIRED", "Bạn chưa có quyền truy cập khu Huấn luyện viên.");
    if (!isAppCoachMealFeedEnabled(req.user)) {
      return deny("APP_COACH_MEAL_FEED_DISABLED", "Bữa ăn khách chưa bật cho tài khoản của bạn.");
    }
    req.coach = { id: req.user.id, role: access.isAdmin ? "admin" : "trainer" };
    return validate(req, res, next);
  };
};

export const registerCoachMealRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/coach-meals", auth: "bearer", operation: "coach_meal.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ query: coachMealQuery }), handler: feed,
  });
  defineRoute(router, {
    method: "get", path: "/coach-meals/:journalId", auth: "bearer", operation: "coach_meal.detail",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: coachMealParams }), handler: detail,
  });
  defineRoute(router, {
    method: "get", path: "/coach-meals/:journalId/photos/:photoId/url", auth: "bearer", operation: "coach_meal.photo",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: coachMealPhotoParams }), handler: photo,
  });
  defineRoute(router, {
    method: "post", path: "/coach-meals/:journalId/read", auth: "bearer", operation: "coach_meal.read",
    limiter: notificationMutationLimiter, validate: input({ params: coachMealParams }), handler: markRead,
  });
  defineRoute(router, {
    method: "get", path: "/coach-meals/:journalId/comments", auth: "bearer", operation: "coach_meal.comments",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: coachMealParams, query: mealPageQuery }), handler: comments,
  });
  defineRoute(router, {
    method: "post", path: "/coach-meals/:journalId/comments", auth: "bearer", operation: "coach_meal.comment",
    limiter: coachingCommentMutationLimiter,
    validate: input({ params: coachMealParams, body: coachMealCommentRequest }), handler: addComment,
  });
};
