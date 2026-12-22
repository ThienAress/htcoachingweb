import { progressQuery } from "@htcoaching/contracts";
import api from "../utils/api";

const progressParams = (days) => {
  progressQuery.parse({ days: String(days) });
  return { days };
};

export const getMyProgress = (days) =>
  api.get("/progress", { params: progressParams(days) });

export const getTrainerClientProgress = (clientId, days) =>
  api.get("/progress/trainer/clients/" + encodeURIComponent(clientId), {
    params: progressParams(days),
  });
