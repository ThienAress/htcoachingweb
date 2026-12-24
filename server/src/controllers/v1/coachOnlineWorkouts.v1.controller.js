import {
  coachDemoVideoResponse, coachOnlineWorkoutRemovedResponse, coachOnlineWorkoutResponse, coachOnlineWorkoutsResponse,
} from "@htcoaching/contracts";
import {
  assignedOnlineWorkout, listOnlineWorkouts, readOnlineWorkout, removeOnlineWorkout, saveOnlineWorkout,
} from "../../services/coachOnlineWorkout.service.js";
import { coachThread } from "./coachThread.js";
import { videoReceiver } from "./receiveVideo.js";
import { respond } from "./respond.js";

const receiveVideo = videoReceiver({ authenticated: false, code: "INVALID_COACH_DEMO_VIDEO" });

export const list = respond(coachOnlineWorkoutsResponse, req => listOnlineWorkouts(req.coach, req.query));
export const read = respond(coachOnlineWorkoutResponse, req => readOnlineWorkout(req.coach, req.params));
export const save = respond(coachOnlineWorkoutResponse, async (req, res) => {
  const { data, created } = await saveOnlineWorkout(req.coach, req.params, req.body);
  if (created) res.status(201);
  return data;
});
export const remove = respond(coachOnlineWorkoutRemovedResponse, req => removeOnlineWorkout(req.coach, req.params));
/** Chỉ trả đường dẫn, như web. Video gắn vào bài tập khi HLV lưu buổi. */
export const demoVideo = respond(coachDemoVideoResponse, async (req, res) => {
  const { path } = await receiveVideo(req, res);
  res.status(201);
  return { url: path };
});
export const { comments, addComment } = coachThread("coaching_day", req => assignedOnlineWorkout(req.coach, req.params));
