import DailyJournal from "../models/DailyJournal.js";
import { listTrainerClientHabits } from "./coachingHabitRead.service.js";
import { changeCoachingHabitStatus, createCoachingHabit, updateCoachingHabit } from "./coachingHabit.service.js";
import { readAssignedClient } from "./coachClients.service.js";
import { customerHabit } from "./customerJournal.service.js";
import { isCoachAssignmentError } from "./effectiveCoach.service.js";
import { getCoachClientWellnessTarget, setClientWellnessTarget } from "./wellnessTarget.service.js";

const fail = (status, code) => Object.assign(new Error(), { status, code });
const unavailable = () => fail(404, "COACH_CLIENT_UNAVAILABLE");
const forClient = (actor, clientId, run) => readAssignedClient(actor, { clientId }, {}, run);
const targetView = target => target && { version: target.version, targets: target.targets, note: target.note };

export const readTarget = (actor, clientId) => forClient(actor, clientId, async () =>
  targetView(await getCoachClientWellnessTarget({ actor, clientId })));

export const saveTarget = (actor, clientId, input) => forClient(actor, clientId, async () => {
  const { data, idempotentReplay } = await setClientWellnessTarget({
    actor, clientId, input: { ...input, requestId: input.requestId.toLowerCase() },
  });
  return { data: targetView(data), created: data.version === 1 && !idempotentReplay };
});

/** Đánh dấu của khách chỉ hiện khi khách đã gửi nhật ký ngày đó, giống phần hồ sơ. */
export const listHabits = (actor, { clientId, dateKey }) => forClient(actor, clientId, async () => {
  const [{ items }, day] = await Promise.all([
    listTrainerClientHabits({ actor, clientId, dateKey }),
    DailyJournal.findOne({ clientId, dateKey, status: "submitted" }).select("habitCompletions").lean(),
  ]);
  const marks = new Map(day?.habitCompletions?.map(mark => [mark.lineageKey, mark.status]));
  return {
    dateKey,
    items: items.filter(item => item.status !== "archived").map(item => ({
      ...customerHabit(item), scheduledToday: item.scheduledToday, currentStreak: item.currentStreak,
      completion: marks.get(item.lineageKey) ?? null,
    })),
  };
});

// Dịch vụ chung luôn đặt lịch cả tuần chứa ngày này và chế độ chia sẻ cho thói quen của HLV.
const definition = ({ requestId, title, description, category, daysOfWeek, dateKey }) => ({
  requestId: requestId.toLowerCase(), title, description, category, schedule: { daysOfWeek, startDateKey: dateKey },
});

export const createHabit = (actor, { clientId, ...input }) => forClient(actor, clientId, async () => {
  const { data, idempotentReplay } = await createCoachingHabit({ actor, clientId, input: definition(input) });
  return { data: customerHabit(data), created: !idempotentReplay };
});

// Thói quen của HLV khác, khách tự tạo và mã không tồn tại cùng trả một lỗi. Khách đã rời thì báo theo khách.
async function changeHabit(run) {
  try {
    return { data: customerHabit((await run()).data) };
  } catch (error) {
    if (isCoachAssignmentError(error) || error.statusCode === 403) throw unavailable();
    throw error;
  }
}

export const editHabit = (actor, habitId, { expectedVersion, ...input }) => changeHabit(() =>
  updateCoachingHabit({ actor, habitId, preserveTarget: true, input: { ...definition(input), expectedVersion } }));

export const archiveHabit = (actor, habitId, { requestId, expectedVersion }) => changeHabit(() =>
  changeCoachingHabitStatus({
    actor, habitId, input: { requestId: requestId.toLowerCase(), expectedVersion, status: "archived" },
  }));
