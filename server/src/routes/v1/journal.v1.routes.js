import {
  habitCreateRequest, habitParams, habitStatusRequest, habitUpdateRequest, journalCorrectionRequest,
  journalSaveRequest, journalSubmitRequest, todayParams,
} from "@htcoaching/contracts";
import {
  correctDay, createHabit, readDay, readHabits, readTarget, readTimeline, saveDay,
  setHabitStatus, submitDay, updateHabit,
} from "../../controllers/v1/journal.v1.controller.js";
import { coachingHabitMutationLimiter, dailyJournalMutationLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const input = schemas => platformInput({
  ...schemas,
  paramsError: { success: false, code: "VALIDATION_FAILED", message: "Ngày hoặc thói quen chưa hợp lệ." },
});

export const registerJournalRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/daily-journals/:dateKey", auth: "bearer",
    operation: "daily_journal.day", validate: input({ params: todayParams }), handler: readDay,
  });
  defineRoute(router, {
    method: "put", path: "/daily-journals/:dateKey", auth: "bearer",
    operation: "daily_journal.update", userLimiter: dailyJournalMutationLimiter,
    validate: input({ params: todayParams, body: journalSaveRequest }), handler: saveDay,
  });
  defineRoute(router, {
    method: "post", path: "/daily-journals/:dateKey/submit", auth: "bearer",
    operation: "daily_journal.submit", userLimiter: dailyJournalMutationLimiter,
    validate: input({ params: todayParams, body: journalSubmitRequest }), handler: submitDay,
  });
  defineRoute(router, {
    method: "post", path: "/daily-journals/:dateKey/corrections", auth: "bearer",
    operation: "daily_journal.correct", userLimiter: dailyJournalMutationLimiter,
    validate: input({ params: todayParams, body: journalCorrectionRequest }), handler: correctDay,
  });
  defineRoute(router, {
    method: "get", path: "/daily-journals/:dateKey/timeline", auth: "bearer",
    operation: "daily_journal.timeline", validate: input({ params: todayParams }), handler: readTimeline,
  });
  defineRoute(router, {
    method: "get", path: "/wellness-targets/me", auth: "bearer",
    operation: "wellness_target.read", validate: input({ query: todayParams }), handler: readTarget,
  });
  defineRoute(router, {
    method: "get", path: "/coaching-habits/me", auth: "bearer",
    operation: "coaching_habit.list", validate: input({ query: todayParams }), handler: readHabits,
  });
  defineRoute(router, {
    method: "post", path: "/coaching-habits", auth: "bearer",
    operation: "coaching_habit.create", userLimiter: coachingHabitMutationLimiter,
    validate: input({ body: habitCreateRequest }), handler: createHabit,
  });
  defineRoute(router, {
    method: "put", path: "/coaching-habits/:id", auth: "bearer",
    operation: "coaching_habit.update", userLimiter: coachingHabitMutationLimiter,
    validate: input({ params: habitParams, body: habitUpdateRequest }), handler: updateHabit,
  });
  defineRoute(router, {
    method: "post", path: "/coaching-habits/:id/status", auth: "bearer",
    operation: "coaching_habit.status", userLimiter: coachingHabitMutationLimiter,
    validate: input({ params: habitParams, body: habitStatusRequest }), handler: setHabitStatus,
  });
};
