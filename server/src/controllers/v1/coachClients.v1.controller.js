import {
  bodyAssessmentsResponse, coachClientAttentionResponse, coachClientResponse, coachClientsResponse, coachSchedulesResponse,
  mealPhotoUrlResponse, workoutPlanListResponse, workoutPlanResponse,
} from "@htcoaching/contracts";
import {
  coachClientAssessments, coachClientAttention, coachClientPhoto, coachClientPlans, listCoachClients, listCoachSchedules,
  readAssignedClient, readCoachClient,
} from "../../services/coachClients.service.js";
import { respond } from "./respond.js";

const assigned = (schema, load) => respond(schema, req => readAssignedClient(req.coach, req.params, req.query, load));

export const list = respond(coachClientsResponse, req => listCoachClients(req.coach));
export const detail = assigned(coachClientResponse, readCoachClient);
export const assessments = assigned(bodyAssessmentsResponse, coachClientAssessments);
export const attention = assigned(coachClientAttentionResponse, coachClientAttention);
export const photo = assigned(mealPhotoUrlResponse, coachClientPhoto);
export const workouts = assigned(workoutPlanListResponse, coachClientPlans);
export const workout = assigned(workoutPlanResponse, coachClientPlans);
export const schedules = respond(coachSchedulesResponse, req => listCoachSchedules(req.coach, req.query));
