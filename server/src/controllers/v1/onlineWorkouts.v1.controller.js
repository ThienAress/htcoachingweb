import multer from "multer";
import { onlineWorkoutResponse, onlineWorkoutSavedResponse, onlineWorkoutsResponse } from "@htcoaching/contracts";
import { MAX_COACHING_VIDEO_SIZE, videoFileFilter } from "../../middlewares/coachingUpload.js";
import { createCoachingVideoStorage } from "../../services/coachingPrivateMedia.service.js";
import {
  listMyOnlineWorkouts, readMyOnlineWorkout, removeExerciseVideo, saveExerciseNote, saveExerciseVideo,
} from "../../services/onlineWorkout.service.js";
import { respond } from "./respond.js";

const readVideo = multer({
  storage: createCoachingVideoStorage({ authenticated: true }),
  fileFilter: (req, file, done) => videoFileFilter(req, file, (error, accepted) => done(null, !error && accepted)),
  limits: { fileSize: MAX_COACHING_VIDEO_SIZE, files: 1, fields: 0, parts: 2 },
}).single("video");

const invalidVideo = () => Object.assign(new Error(), { status: 400, code: "INVALID_ONLINE_WORKOUT_VIDEO" });

/** Tệp đi thẳng tới kho riêng tư, không nằm trong bộ nhớ máy chủ. Lỗi 400 của kho nghĩa là tệp không phải video. */
const receiveVideo = (req, res) => new Promise((resolve, reject) => {
  readVideo(req, res, error => {
    if (error) return reject(error instanceof multer.MulterError || error.http_code === 400 ? invalidVideo() : error);
    return req.file ? resolve(req.file) : reject(invalidVideo());
  });
});

export const list = respond(onlineWorkoutsResponse, req => listMyOnlineWorkouts(req.user.id, req.query));
export const read = respond(onlineWorkoutResponse, req => readMyOnlineWorkout(req.user.id, req.params));
export const note = respond(onlineWorkoutSavedResponse, req => saveExerciseNote(req.user.id, req.params, req.body.note.trim()));
export const video = respond(onlineWorkoutSavedResponse, (req, res) =>
  saveExerciseVideo(req.user.id, req.params, () => receiveVideo(req, res)));
export const removeVideo = respond(onlineWorkoutSavedResponse, req => removeExerciseVideo(req.user.id, req.params));
