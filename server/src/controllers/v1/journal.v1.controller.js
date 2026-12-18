import {
  habitListResponse, habitResponse, journalDayResponse, journalTimelineResponse, wellnessTargetResponse,
} from "@htcoaching/contracts";
import { changeCoachingHabitStatus, createCoachingHabit, updateCoachingHabit } from "../../services/coachingHabit.service.js";
import {
  changeCustomerJournal, customerHabit, customerHabits, customerJournalDay, customerTarget, customerTimeline,
} from "../../services/customerJournal.service.js";
import { journalError } from "../../services/dailyJournalAccess.service.js";
import { correctDailyJournal, saveDailyJournal, submitDailyJournal } from "../../services/dailyJournal.service.js";
import { getRequestActor } from "../../utils/requestActor.js";
import { respond } from "./respond.js";

export const readDay = respond(journalDayResponse, req => customerJournalDay(getRequestActor(req), req.params.dateKey));
export const readTimeline = respond(journalTimelineResponse, req => customerTimeline(getRequestActor(req), req.params.dateKey));
export const readTarget = respond(wellnessTargetResponse, req => customerTarget(getRequestActor(req), req.query.dateKey));
export const readHabits = respond(habitListResponse, req => customerHabits(getRequestActor(req), req.query.dateKey));

const writeDay = command => respond(journalDayResponse, req =>
  changeCustomerJournal(command, getRequestActor(req), req.params.dateKey, req.body));

export const saveDay = writeDay(saveDailyJournal);
export const submitDay = writeDay(submitDailyJournal);
export const correctDay = writeDay(correctDailyJournal);

const writeHabit = command => respond(habitResponse, async (req, res) => {
  const actor = getRequestActor(req);
  // Dịch vụ chung cũng có nhánh quản lý học viên, chỉ cho phép chủ thói quen ở đây.
  if (actor.role !== "user") throw journalError(403, "Cần tài khoản khách.", "COACHING_HABIT_FORBIDDEN");
  const result = await command({ actor, habitId: req.params.id, input: req.body });
  if (command === createCoachingHabit && !result.idempotentReplay) res.status(201);
  return customerHabit(result.data);
});

export const createHabit = writeHabit(createCoachingHabit);
export const updateHabit = writeHabit(args => updateCoachingHabit({ ...args, preserveTarget: true }));
export const setHabitStatus = writeHabit(changeCoachingHabitStatus);
