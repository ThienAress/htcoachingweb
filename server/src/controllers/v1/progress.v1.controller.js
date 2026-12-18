import {
  bodyAssessmentsResponse, progressResponse, weeklyCheckinResponse, weeklyHistoryResponse, weeklyPeriodsResponse,
} from "@htcoaching/contracts";
import {
  customerAssessments, customerPeriods, customerProgress, customerWeek, customerWeekHistory,
} from "../../services/customerProgress.service.js";
import { correctWeeklyCheckin, saveWeeklyCheckin, submitWeeklyCheckin } from "../../services/weeklyCheckin.service.js";
import { getRequestActor } from "../../utils/requestActor.js";
import { respond } from "./respond.js";

export const readPeriods = respond(weeklyPeriodsResponse, req => customerPeriods(getRequestActor(req)));
export const readWeek = respond(weeklyCheckinResponse, req =>
  customerWeek(getRequestActor(req), req.params.weekStartDateKey));
export const readWeekHistory = respond(weeklyHistoryResponse, req =>
  customerWeekHistory(getRequestActor(req), req.params.weekStartDateKey, req.query));
export const readProgress = respond(progressResponse, req => customerProgress(getRequestActor(req), req.query.days));
export const readAssessments = respond(bodyAssessmentsResponse, req => customerAssessments(getRequestActor(req), req.query));

const changeWeek = command => respond(weeklyCheckinResponse, async req => {
  const actor = getRequestActor(req);
  const { weekStartDateKey } = req.params;
  const { requestId, expectedRevision, patch, reason } = req.body;
  const result = await command({ actor, weekStartDateKey, requestId, expectedRevision, patch, reason });
  return customerWeek(actor, weekStartDateKey, result.data);
});

export const saveWeek = changeWeek(saveWeeklyCheckin);
export const submitWeek = changeWeek(submitWeeklyCheckin);
export const correctWeek = changeWeek(correctWeeklyCheckin);
