import { coachTargetResponse, habitListResponse, habitResponse } from "@htcoaching/contracts";
import {
  archiveHabit, createHabit, editHabit, listHabits, readTarget, saveTarget,
} from "../../services/coachGoals.service.js";
import { respond } from "./respond.js";

const write = (schema, run) => respond(schema, async (req, res) => {
  const { data, created } = await run(req);
  if (created) res.status(201);
  return data;
});

export const target = respond(coachTargetResponse, req => readTarget(req.coach, req.params.clientId));
export const changeTarget = write(coachTargetResponse, req => saveTarget(req.coach, req.params.clientId, req.body));
export const habits = respond(habitListResponse, req => listHabits(req.coach, req.query));
export const addHabit = write(habitResponse, req => createHabit(req.coach, req.body));
export const changeHabit = write(habitResponse, req => editHabit(req.coach, req.params.id, req.body));
export const removeHabit = write(habitResponse, req => archiveHabit(req.coach, req.params.id, req.body));
