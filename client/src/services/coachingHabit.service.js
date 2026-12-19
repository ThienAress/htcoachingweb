import {
  habitCreateRequest, habitStatusRequest, habitUpdateRequest, todayParams,
} from "@htcoaching/contracts";
import { z } from "zod";
import api from "../utils/api";

// HLV có thể giữ mục tiêu và đơn vị của thói quen cũ.
const habitGoal = {
  target: z.number().min(0).max(100000).nullish(),
  unit: z.string().max(40).optional(),
};
const webHabitCreate = habitCreateRequest.extend(habitGoal);
const webHabitUpdate = habitUpdateRequest.extend(habitGoal);

export const listMyCoachingHabits = (dateKey) =>
  api.get("/coaching-habits/me", { params: todayParams.parse({ dateKey }) });

export const createMyCoachingHabit = (data) =>
  api.post("/coaching-habits", webHabitCreate.parse(data));

export const changeCoachingHabitStatus = (id, data) =>
  api.post(
    "/coaching-habits/" + encodeURIComponent(id) + "/status",
    habitStatusRequest.parse(data),
  );

export const updateCoachingHabitDefinition = (id, data) =>
  api.put("/coaching-habits/" + encodeURIComponent(id), webHabitUpdate.parse(data));

export const listTrainerClientHabits = (clientId, dateKey) =>
  api.get(
    "/coaching-habits/trainer/clients/" + encodeURIComponent(clientId),
    { params: todayParams.parse({ dateKey }) },
  );

export const createTrainerClientHabit = (clientId, data) =>
  api.post(
    "/coaching-habits/trainer/clients/" + encodeURIComponent(clientId),
    webHabitCreate.parse(data),
  );
