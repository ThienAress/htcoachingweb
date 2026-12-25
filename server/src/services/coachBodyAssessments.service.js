import { getMonthWeekPeriod } from "../utils/dateKey.js";
import { publishBodyAssessment, saveBodyAssessment } from "./bodyAssessment.service.js";
import { getTrainerBodyAssessment } from "./bodyAssessmentRead.service.js";
import { readAssignedClient } from "./coachClients.service.js";
import { reportingCalendar } from "./customerProgress.service.js";

const forClient = (actor, clientId, run) => readAssignedClient(actor, { clientId }, {}, run);
const sheet = snapshot => snapshot ? {
  measuredDateKey: snapshot.measuredDateKey || null, deviceLabel: snapshot.deviceLabel ?? "",
  referenceBasis: snapshot.referenceBasis || "unspecified", note: snapshot.note ?? "", segments: snapshot.segments,
} : null;
const weekView = (weekStartDateKey, assessment) => ({
  weekStartDateKey, revision: assessment?.revision ?? 0,
  draft: sheet(assessment?.draft), published: sheet(assessment?.published),
});

/** App chọn được các kỳ đã bắt đầu trong 12 tháng gần nhất. */
export const readAssessment = (actor, clientId, { weekStartDateKey }) => forClient(actor, clientId, async () => {
  const { today, periods } = reportingCalendar(new Date(), 11);
  const week = weekStartDateKey ?? getMonthWeekPeriod(today).startDateKey;
  const { assessment } = await getTrainerBodyAssessment({ actor, clientId, weekStartDateKey: week });
  return { ...weekView(week, assessment), today, periods: periods.filter(period => period.rangeStartDateKey <= today) };
});

const write = (run, actor, { clientId, weekStartDateKey }, body) => forClient(actor, clientId, async () => {
  const { assessment } = await run({
    actor, clientId, weekStartDateKey, body: { ...body, requestId: body.requestId.toLowerCase() },
  });
  return weekView(weekStartDateKey, assessment);
});

export const saveAssessment = (actor, params, { draft, ...body }) => write(saveBodyAssessment, actor, params, {
  ...body, draft: { ...draft, measuredDateKey: draft.measuredDateKey ?? "" },
});
export const publishAssessment = (actor, params, body) => write(publishBodyAssessment, actor, params, body);
