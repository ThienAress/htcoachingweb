import {
  coachOnlineWorkoutRemovedResponse, coachOnlineWorkoutResponse, coachOnlineWorkoutsResponse,
} from "@htcoaching/contracts";
import {
  assignedOnlineWorkout, listOnlineWorkouts, readOnlineWorkout, removeOnlineWorkout, saveOnlineWorkout,
} from "../../services/coachOnlineWorkout.service.js";
import { coachThread } from "./coachThread.js";
import { respond } from "./respond.js";

export const list = respond(coachOnlineWorkoutsResponse, req => listOnlineWorkouts(req.coach, req.query));
export const read = respond(coachOnlineWorkoutResponse, req => readOnlineWorkout(req.coach, req.params));
export const save = respond(coachOnlineWorkoutResponse, async (req, res) => {
  const { data, created } = await saveOnlineWorkout(req.coach, req.params, req.body);
  if (created) res.status(201);
  return data;
});
export const remove = respond(coachOnlineWorkoutRemovedResponse, req => removeOnlineWorkout(req.coach, req.params));
export const { comments, addComment } = coachThread("coaching_day", req => assignedOnlineWorkout(req.coach, req.params));
