import { onlineWorkoutResponse, onlineWorkoutSavedResponse, onlineWorkoutsResponse } from "@htcoaching/contracts";
import {
  listMyOnlineWorkouts, readMyOnlineWorkout, removeExerciseVideo, saveExerciseNote, saveExerciseVideo,
} from "../../services/onlineWorkout.service.js";
import { videoReceiver } from "./receiveVideo.js";
import { respond } from "./respond.js";

const receiveVideo = videoReceiver({ authenticated: true, code: "INVALID_ONLINE_WORKOUT_VIDEO" });

export const list = respond(onlineWorkoutsResponse, req => listMyOnlineWorkouts(req.user.id, req.query));
export const read = respond(onlineWorkoutResponse, req => readMyOnlineWorkout(req.user.id, req.params));
export const note = respond(onlineWorkoutSavedResponse, req => saveExerciseNote(req.user.id, req.params, req.body.note.trim()));
export const video = respond(onlineWorkoutSavedResponse, (req, res) =>
  saveExerciseVideo(req.user.id, req.params, () => receiveVideo(req, res)));
export const removeVideo = respond(onlineWorkoutSavedResponse, req => removeExerciseVideo(req.user.id, req.params));
