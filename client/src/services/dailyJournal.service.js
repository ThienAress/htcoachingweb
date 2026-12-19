import {
  journalCorrectionRequest,
  journalSaveRequest,
  journalSubmitRequest,
  mealAssignmentRequest,
  nutritionSubmitRequest,
} from "@htcoaching/contracts";
import { z } from "zod";
import api from "../utils/api";

// Web lưu cả thực đơn trong bản nháp, v1 có thao tác riêng cho từng bữa.
const nutrition = z.strictObject({
  assignment: mealAssignmentRequest.pick({ savedMealPlanId: true }).nullish(),
  entries: z.array(z.looseObject({})).optional(),
});
const webJournalSave = journalSaveRequest.extend({
  patch: journalSaveRequest.shape.patch.safeExtend({ nutrition: nutrition.optional() }),
});

export const getDailyJournal = (dateKey) =>
  api.get("/daily-journals/" + encodeURIComponent(dateKey));

export const saveDailyJournal = (dateKey, data) =>
  api.put("/daily-journals/" + encodeURIComponent(dateKey), webJournalSave.parse(data));

export const submitDailyJournal = (dateKey, data) =>
  api.post(
    "/daily-journals/" + encodeURIComponent(dateKey) + "/submit",
    journalSubmitRequest.parse(data),
  );

export const submitDailyJournalNutrition = (dateKey, data) =>
  api.post(
    "/daily-journals/" + encodeURIComponent(dateKey) + "/nutrition/submit",
    nutritionSubmitRequest.parse(data),
  );

export const correctDailyJournal = (dateKey, data) =>
  api.post(
    "/daily-journals/" + encodeURIComponent(dateKey) + "/corrections",
    journalCorrectionRequest.parse(data),
  );

export const getDailyJournalRevisions = (dateKey, params) =>
  api.get(
    "/daily-journals/" + encodeURIComponent(dateKey) + "/revisions",
    { params },
  );

export const getDailyJournalTimeline = (dateKey) =>
  api.get(
    "/daily-journals/" + encodeURIComponent(dateKey) + "/timeline",
  );
