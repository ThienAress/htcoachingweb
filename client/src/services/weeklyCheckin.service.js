import {
  weeklyCorrectionRequest, weeklyParams, weeklySaveRequest, weeklySubmitRequest,
} from "@htcoaching/contracts";
import api from "../utils/api";

const base = (weekStartDateKey) =>
  "/weekly-checkins/" + encodeURIComponent(weeklyParams.shape.weekStartDateKey.parse(weekStartDateKey));

export const getWeeklyCheckin = (weekStartDateKey) =>
  api.get(base(weekStartDateKey));

export const saveWeeklyCheckin = (weekStartDateKey, payload) =>
  api.put(base(weekStartDateKey), weeklySaveRequest.parse(payload));

export const submitWeeklyCheckin = (weekStartDateKey, payload) =>
  api.post(base(weekStartDateKey) + "/submit", weeklySubmitRequest.parse(payload));

export const correctWeeklyCheckin = (weekStartDateKey, payload) =>
  api.post(base(weekStartDateKey) + "/corrections", weeklyCorrectionRequest.parse(payload));

export const reviewTrainerWeeklyCheckin = (
  clientId,
  weekStartDateKey,
  payload,
) =>
  api.post(
    "/weekly-checkins/trainer/clients/" +
      encodeURIComponent(clientId) +
      "/" +
      encodeURIComponent(weekStartDateKey) +
      "/review",
    payload,
  );
