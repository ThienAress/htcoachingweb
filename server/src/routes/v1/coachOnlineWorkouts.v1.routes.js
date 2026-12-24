import {
  coachMealCommentRequest, coachOnlineWorkoutParams, coachOnlineWorkoutQuery, coachOnlineWorkoutRequest, mealPageQuery,
} from "@htcoaching/contracts";
import { addComment, comments, demoVideo, list, read, remove, save } from "../../controllers/v1/coachOnlineWorkouts.v1.controller.js";
import { coachingFeedbackUploadLimiter } from "../../middlewares/coachingUpload.js";
import { coachingCommentMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

const reading = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const writing = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1WriteLimiter };

export function registerCoachOnlineWorkoutRoutes(router) {
  // Web chưa giới hạn lượt tải video mẫu theo giờ. App dùng chung bộ đếm 60 video mỗi giờ của từng tài khoản.
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-demo-videos", operation: "coach_demo_video.create",
    userLimiter: [v1WriteLimiter, coachingFeedbackUploadLimiter], validate: coachInput(), handler: demoVideo,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-online-workouts", operation: "coach_online_workout.list",
    validate: coachInput({ query: coachOnlineWorkoutQuery }), handler: list,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-online-workouts/:clientId/:dateKey", operation: "coach_online_workout.read",
    validate: coachInput({ params: coachOnlineWorkoutParams }), handler: read,
  });
  defineRoute(router, {
    ...writing, method: "put", path: "/coach-online-workouts/:clientId/:dateKey", operation: "coach_online_workout.save",
    validate: coachInput({ params: coachOnlineWorkoutParams, body: coachOnlineWorkoutRequest }), handler: save,
  });
  defineRoute(router, {
    ...writing, method: "delete", path: "/coach-online-workouts/:clientId/:dateKey", operation: "coach_online_workout.delete",
    validate: coachInput({ params: coachOnlineWorkoutParams }), handler: remove,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-online-workouts/:clientId/:dateKey/comments", operation: "coach_online_workout.comments",
    validate: coachInput({ params: coachOnlineWorkoutParams, query: mealPageQuery }), handler: comments,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-online-workouts/:clientId/:dateKey/comments", operation: "coach_online_workout.comment",
    userLimiter: [v1WriteLimiter, coachingCommentMutationLimiter],
    validate: coachInput({ params: coachOnlineWorkoutParams, body: coachMealCommentRequest }), handler: addComment,
  });
}
