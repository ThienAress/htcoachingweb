import {
  bookingCancelRequest, bookingEditRequest, bookingRequest, busyTimesQuery,
  exerciseQuery, trainingWeekQuery, workoutParams, workoutPlanQuery,
} from "@htcoaching/contracts";
import {
  busyTimes, cancelBooking, createBooking, editBooking, exercise, exercises, plan, plans, week,
} from "../../controllers/v1/workouts.v1.controller.js";
import { apiLimiter, scheduleMutationLimiter } from "../../middlewares/rateLimit.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const paramsError = {
  success: false, code: "INVALID_WORKOUT_ID", message: "Vui lòng chọn lại nội dung tập luyện.",
};

function customer(options) {
  const validate = validateV1({ ...options, paramsError });
  return (req, res, next) => {
    if (req.user.role !== "user") return sendApiError(res, { status: 403 }, req.v1Operation);
    return validate(req, res, next);
  };
}

export function registerWorkoutRoutes(router) {
  defineRoute(router, {
    method: "get", path: "/workout-plans/me", auth: "bearer", operation: "workout_plan.list",
    limiter: apiLimiter, validate: customer({ query: workoutPlanQuery }),
    handler: plans,
  });
  defineRoute(router, {
    method: "get", path: "/workout-plans/:id", auth: "bearer", operation: "workout_plan.detail",
    limiter: apiLimiter, validate: customer({ params: workoutParams }),
    handler: plan,
  });
  defineRoute(router, {
    method: "get", path: "/exercises", auth: "bearer", operation: "exercise.list",
    limiter: apiLimiter, validate: validateV1({ query: exerciseQuery }),
    handler: exercises,
  });
  defineRoute(router, {
    method: "get", path: "/exercises/:id", auth: "bearer", operation: "exercise.detail",
    limiter: apiLimiter, validate: validateV1({ params: workoutParams, paramsError }),
    handler: exercise,
  });
  defineRoute(router, {
    method: "get", path: "/training-bookings/me", auth: "bearer", operation: "training_booking.week",
    limiter: apiLimiter, validate: customer({ query: trainingWeekQuery }),
    handler: week,
  });
  defineRoute(router, {
    method: "get", path: "/training-bookings/busy-times", auth: "bearer", operation: "training_booking.busy_times",
    limiter: apiLimiter, validate: customer({ query: busyTimesQuery }),
    handler: busyTimes,
  });
  defineRoute(router, {
    method: "post", path: "/training-bookings", auth: "bearer", operation: "training_booking.create",
    limiter: scheduleMutationLimiter, validate: customer({ body: bookingRequest }),
    handler: createBooking,
  });
  defineRoute(router, {
    method: "put", path: "/training-bookings/:id", auth: "bearer", operation: "training_booking.update",
    limiter: scheduleMutationLimiter, validate: customer({ params: workoutParams, body: bookingEditRequest }),
    handler: editBooking,
  });
  defineRoute(router, {
    method: "delete", path: "/training-bookings/:id", auth: "bearer", operation: "training_booking.cancel",
    limiter: scheduleMutationLimiter, validate: customer({ params: workoutParams, body: bookingCancelRequest }),
    handler: cancelBooking,
  });
}
