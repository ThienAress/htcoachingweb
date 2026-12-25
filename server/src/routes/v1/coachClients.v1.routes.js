import {
  assessmentQuery, bookingCancelRequest, busyTimesQuery, coachClientAttentionQuery, coachClientParams, coachClientPhotoParams, coachClientQuery,
  coachClientWorkoutParams, coachMealParams, coachScheduleEditRequest, coachScheduleRequest, mealPageQuery, workoutParams,
} from "@htcoaching/contracts";
import { isAppCoachClientsEnabled } from "../../config/appCoachClients.js";
import {
  assessments, attention, detail, list, photo, schedules, workout, workouts,
} from "../../controllers/v1/coachClients.v1.controller.js";
import {
  busyTimes, cancelSchedule, createSchedule, editSchedule,
} from "../../controllers/v1/coachSchedules.v1.controller.js";
import {
  scheduleMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
} from "../../middlewares/rateLimit.js";
import { resolveTrainerAccess } from "../../services/trainerAccess.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

/** Cổng chung của HLV trên app: danh sách khách, lịch dạy, giáo án, mục tiêu và thói quen. */
export function coachInput(schemas) {
  const validate = validateV1({
    ...schemas,
    paramsError: { success: false, code: "VALIDATION_FAILED", message: "Hãy chọn lại khách và nội dung cần xem." },
  });
  return async (req, res, next) => {
    const access = await resolveTrainerAccess(req.user);
    if (!isAppCoachClientsEnabled(req.user, access)) {
      return sendApiError(res, { status: 403, code: "APP_COACH_CLIENTS_DISABLED" }, req.v1Operation, {
        fallbackMessage: "Danh sách khách chưa bật cho tài khoản của bạn.",
      });
    }
    // Không chuyển vai trò quản trị: nhiều dịch vụ dùng chung với web bỏ qua bước kiểm người phụ trách khi actor là admin.
    req.coach = { id: req.user.id, role: "trainer" };
    return validate(req, res, next);
  };
}

export function registerCoachClientRoutes(router) {
  defineRoute(router, {
    method: "get", path: "/coach-clients", auth: "bearer",
    operation: "coach_client.list", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput(), handler: list,
  });
  defineRoute(router, {
    method: "get", path: "/coach-clients/:clientId", auth: "bearer",
    operation: "coach_client.detail", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientParams, query: coachClientQuery }), handler: detail,
  });
  defineRoute(router, {
    method: "get", path: "/coach-clients/:clientId/photos/:photoId/url", auth: "bearer",
    operation: "coach_client.photo", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientPhotoParams, query: coachMealParams }), handler: photo,
  });
  defineRoute(router, {
    method: "get", path: "/coach-clients/:clientId/workout-plans", auth: "bearer",
    operation: "coach_client.workouts", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientParams, query: mealPageQuery }), handler: workouts,
  });
  defineRoute(router, {
    method: "get", path: "/coach-clients/:clientId/workout-plans/:planId", auth: "bearer",
    operation: "coach_client.workout", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientWorkoutParams }), handler: workout,
  });
  defineRoute(router, {
    method: "get", path: "/coach-clients/:clientId/body-assessments", auth: "bearer",
    operation: "coach_client.assessments", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientParams, query: assessmentQuery }), handler: assessments,
  });
  defineRoute(router, {
    method: "get", path: "/coach-attention-items/:clientId", auth: "bearer",
    operation: "coach_client.attention", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ params: coachClientParams, query: coachClientAttentionQuery }), handler: attention,
  });
  defineRoute(router, {
    method: "get", path: "/coach-schedules", auth: "bearer",
    operation: "coach_schedule.list", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ query: mealPageQuery }), handler: schedules,
  });
  defineRoute(router, {
    method: "get", path: "/coach-schedules/busy-times", auth: "bearer",
    operation: "coach_schedule.busy_times", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: coachInput({ query: busyTimesQuery }), handler: busyTimes,
  });
  const change = { auth: "bearer", limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, scheduleMutationLimiter] };
  defineRoute(router, {
    ...change, method: "post", path: "/coach-schedules", operation: "coach_schedule.create",
    validate: coachInput({ body: coachScheduleRequest }), handler: createSchedule,
  });
  defineRoute(router, {
    ...change, method: "put", path: "/coach-schedules/:id", operation: "coach_schedule.update",
    validate: coachInput({ params: workoutParams, body: coachScheduleEditRequest }), handler: editSchedule,
  });
  defineRoute(router, {
    ...change, method: "delete", path: "/coach-schedules/:id", operation: "coach_schedule.cancel",
    validate: coachInput({ params: workoutParams, body: bookingCancelRequest }), handler: cancelSchedule,
  });
}
