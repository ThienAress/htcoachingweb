import {
  onlineWorkoutExerciseParams, onlineWorkoutNoteRequest, onlineWorkoutParams, onlineWorkoutQuery,
} from "@htcoaching/contracts";
import { list, note, read, removeVideo, video } from "../../controllers/v1/onlineWorkouts.v1.controller.js";
import { coachingFeedbackUploadLimiter } from "../../middlewares/coachingUpload.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const paramsError = {
  success: false, code: "INVALID_ONLINE_WORKOUT_LINK", message: "Bài tập không hợp lệ. Vui lòng mở lại từ danh sách.",
};
const reading = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const writing = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1WriteLimiter };
const exercise = { params: onlineWorkoutExerciseParams, paramsError };

/** Khách tập theo ngày. Mọi thao tác chỉ tìm trong các ngày của chính người đăng nhập. */
export function registerOnlineWorkoutRoutes(router) {
  defineRoute(router, {
    ...reading, method: "get", path: "/online-workouts", operation: "online_workout.list",
    validate: validateV1({ query: onlineWorkoutQuery }), handler: list,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/online-workouts/:dateKey", operation: "online_workout.read",
    validate: validateV1({ params: onlineWorkoutParams, paramsError }), handler: read,
  });
  defineRoute(router, {
    ...writing, method: "put", path: "/online-workouts/:dateKey/exercises/:exerciseId/note", operation: "online_workout.note",
    validate: validateV1({ ...exercise, body: onlineWorkoutNoteRequest }), handler: note,
  });
  // Chung bộ đếm lượt tải với web để tổng số video mỗi giờ không tăng gấp đôi.
  defineRoute(router, {
    ...writing, method: "put", path: "/online-workouts/:dateKey/exercises/:exerciseId/video", operation: "online_workout.video",
    userLimiter: [v1WriteLimiter, coachingFeedbackUploadLimiter], validate: validateV1(exercise), handler: video,
  });
  defineRoute(router, {
    ...writing, method: "delete", path: "/online-workouts/:dateKey/exercises/:exerciseId/video", operation: "online_workout.video_remove",
    validate: validateV1(exercise), handler: removeVideo,
  });
}
