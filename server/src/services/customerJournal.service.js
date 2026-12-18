import DailyJournal from "../models/DailyJournal.js";
import { journalError, isJournalDateEditable } from "./dailyJournalAccess.service.js";
import { toDailyJournalDto } from "./dailyJournalDto.service.js";
import { assertCustomerJournalRead } from "./dailyJournalRead.service.js";
import { getDailyJournalTimeline } from "./dailyJournalTimeline.service.js";
import { listMyCoachingHabits } from "./coachingHabitRead.service.js";
import { getClientWellnessTargetForDate } from "./wellnessTarget.service.js";
import { resolveTodayEligibility } from "./todayDashboard.service.js";

export const customerJournalDay = async (actor, dateKey, saved) => {
  const eligibility = await resolveTodayEligibility(actor.id);
  const { accessMode } = eligibility;
  if (!eligibility.canViewSources) {
    throw journalError(403, "Cần gói tập còn hiệu lực.", "JOURNAL_ENTITLEMENT_REQUIRED");
  }
  const canEdit = eligibility.public.status === "active" && isJournalDateEditable(dateKey)
    && process.env.TODAY_JOURNAL_WRITES_ENABLED === "true";
  const journal = saved ?? toDailyJournalDto(
    await DailyJournal.findOne({ clientId: actor.id, dateKey })
      .select("wellness notes.shared revision status correctionCount").lean(),
  );
  return {
    dateKey, accessMode, canEdit,
    canManageHabits: canEdit && process.env.TODAY_HABIT_WRITES_ENABLED === "true",
    journalId: journal?.revision ? journal._id : null,
    revision: journal?.revision ?? 0,
    status: journal?.status ?? "draft",
    correctionCount: journal?.correctionCount ?? 0,
    wellness: journal?.wellness ?? toDailyJournalDto({}).wellness,
    sharedNote: accessMode === "coaching" ? journal?.notes.shared ?? "" : null,
  };
};

export const changeCustomerJournal = async (command, actor, dateKey, input) => {
  const { requestId, expectedRevision, patch, reason } = input;
  const args = { actor, dateKey, requestId, expectedRevision, patch, reason, partialJournal: true };
  let result;
  try {
    result = await command(args);
  } catch (error) {
    // Chỉ mục duy nhất có thể do hàng đợi bữa ăn vừa tạo. Kiểm lại trong giao dịch mới.
    if (error.codeName !== "STALE_REVISION" || expectedRevision !== 0) throw error;
    result = await command(args);
  }
  return customerJournalDay(actor, dateKey, result.data);
};

const requireCoaching = async actor => {
  const access = await assertCustomerJournalRead(actor.id, actor.role);
  if (access.accessMode !== "coaching") {
    throw journalError(403, "Mục này dành cho khách có HLV.", "COACHING_REQUIRED");
  }
};

export const customerTarget = async (actor, dateKey) => {
  await requireCoaching(actor);
  const target = await getClientWellnessTargetForDate({ clientId: actor.id, dateKey });
  return target && { targets: target.targets, note: target.note };
};

export const customerTimeline = async (actor, dateKey) => {
  await requireCoaching(actor);
  const events = await getDailyJournalTimeline({ clientId: actor.id, dateKey });
  return events.slice(0, 8).map(({ id, at, label, metadata }) => ({
    id, at, label, actorRole: metadata?.actorRole ?? null,
  }));
};

export const customerHabit = habit => ({
  id: habit._id, version: habit.version, createdByRole: habit.createdByRole,
  status: habit.status, title: habit.title, description: habit.description,
  category: habit.category, visibility: habit.visibility,
  schedule: {
    daysOfWeek: habit.schedule.daysOfWeek,
    startDateKey: habit.schedule.startDateKey,
    endDateKey: habit.schedule.endDateKey ?? null,
  },
});

export const customerHabits = async (actor, dateKey) => {
  const habits = await listMyCoachingHabits({
    clientId: actor.id, clientRole: actor.role, dateKey, includeCompletion: true,
  });
  const visible = habits.items.filter(item =>
    (item.status === "active" && item.withinScheduleRange) ||
    (item.status === "paused" && item.createdByRole === "user"));
  return {
    dateKey,
    items: visible.map(item => ({
      ...customerHabit(item), scheduledToday: item.scheduledToday,
      currentStreak: item.currentStreak, completion: item.completion,
    })),
  };
};
