import {
  bookingCancelRequest, bookingEditRequest, bookingRequest, busyTimesQuery,
  catalogReviewRequest, exerciseQuery, exerciseReviewParams, exerciseSuggestionRequest, mealPageQuery,
  trainingWeekQuery, workoutParams, workoutPlanQuery,
} from "@htcoaching/contracts";
import {
  busyTimes, cancelBooking, createBooking, editBooking, exercise, exercises, plan, plans, suggestExercise, week,
} from "../../controllers/v1/workouts.v1.controller.js";
import { exerciseReviews } from "../../controllers/v1/catalogReviews.v1.controller.js";
import {
  v1IpLimiter, v1ReadLimiter, v1WriteLimiter, exerciseReviewMutationLimiter, exerciseSuggestionLimiter, scheduleMutationLimiter,
} from "../../middlewares/rateLimit.js";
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
  const review = { params: exerciseReviewParams, paramsError };
  defineRoute(router, {
    method: "get", path: "/exercises/:exerciseId/reviews", auth: "bearer", operation: "exercise_review.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1({ ...review, query: mealPageQuery }), handler: exerciseReviews.list,
  });
  defineRoute(router, {
    method: "put", path: "/exercises/:exerciseId/reviews/me", auth: "bearer", operation: "exercise_review.save",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, exerciseReviewMutationLimiter],
    validate: validateV1({ ...review, body: catalogReviewRequest }), handler: exerciseReviews.save,
  });
  defineRoute(router, {
    method: "delete", path: "/exercises/:exerciseId/reviews/me", auth: "bearer", operation: "exercise_review.remove",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, exerciseReviewMutationLimiter],
    validate: validateV1(review), handler: exerciseReviews.remove,
  });
  defineRoute(router, {
    method: "post", path: "/exercise-suggestions", auth: "bearer", operation: "exercise_suggestion.create",
    limiter: exerciseSuggestionLimiter, validate: validateV1({ body: exerciseSuggestionRequest }),
    handler: suggestExercise,
  });
  defineRoute(router, {
    method: "get", path: "/workout-plans/me", auth: "bearer", operation: "workout_plan.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: customer({ query: workoutPlanQuery }),
    handler: plans,
  });
  defineRoute(router, {
    method: "get", path: "/workout-plans/:id", auth: "bearer", operation: "workout_plan.detail",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: customer({ params: workoutParams }),
    handler: plan,
  });
  defineRoute(router, {
    method: "get", path: "/exercises", auth: "bearer", operation: "exercise.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1({ query: exerciseQuery }),
    handler: exercises,
  });
  defineRoute(router, {
    method: "get", path: "/exercises/:id", auth: "bearer", operation: "exercise.detail",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1({ params: workoutParams, paramsError }),
    handler: exercise,
  });
  defineRoute(router, {
    method: "get", path: "/training-bookings/me", auth: "bearer", operation: "training_booking.week",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: customer({ query: trainingWeekQuery }),
    handler: week,
  });
  defineRoute(router, {
    method: "get", path: "/training-bookings/busy-times", auth: "bearer", operation: "training_booking.busy_times",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: customer({ query: busyTimesQuery }),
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
