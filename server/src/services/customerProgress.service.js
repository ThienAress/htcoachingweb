import { weeklyMeasurements } from "@htcoaching/contracts";
import { addDaysToDateKey, getMonthWeekPeriods, getVietnamDateKey } from "../utils/dateKey.js";
import { listBodyAssessments } from "./bodyAssessmentRead.service.js";
import { resolveCustomerDashboardAccess } from "./customerDashboardAccess.service.js";
import { getClientProgress, progressError } from "./progress.service.js";
import { resolveTodayEligibility } from "./todayDashboard.service.js";
import {
  assertMonthWeekPeriodKey, assertWeeklyCheckinEditWindow, assertWeeklyCheckinWritesEnabled, weeklyCheckinError,
} from "./weeklyCheckinAccess.service.js";
import { getMyWeeklyCheckin, listWeeklyCheckinRevisions } from "./weeklyCheckinRead.service.js";

const measurements = Object.keys(weeklyMeasurements.shape);
const measurementPaths = new Map(measurements.map(key => ["body." + key, key]));

export const reportingCalendar = (now = new Date(), monthsBack = 3) => {
  const today = getVietnamDateKey(now);
  const periods = [];
  let cursor = today;
  for (let offset = 0; offset <= monthsBack; offset++) {
    const month = getMonthWeekPeriods(cursor);
    periods.unshift(...month);
    cursor = addDaysToDateKey(month[0].rangeStartDateKey, -1);
  }
  return { today, periods };
};

const weeklyAccess = async actor => {
  const eligibility = await resolveTodayEligibility(actor.id);
  if (!eligibility.canViewSources || actor.role !== "user") {
    throw weeklyCheckinError(403, "Cần gói tập còn hiệu lực.", "WEEKLY_CHECKIN_ENTITLEMENT_REQUIRED");
  }
  return eligibility;
};

export const customerPeriods = async actor => {
  const { accessMode } = await weeklyAccess(actor);
  return { ...reportingCalendar(), accessMode };
};

const writeMode = (key, status) => {
  if (status !== "active") return "closed";
  try {
    assertWeeklyCheckinWritesEnabled();
    return assertWeeklyCheckinEditWindow(key);
  } catch (error) {
    if (["WEEKLY_CHECKIN_EDIT_WINDOW_CLOSED", "WEEKLY_CHECKIN_WRITES_DISABLED"].includes(error.codeName)) {
      return "closed";
    }
    throw error;
  }
};

export const customerWeek = async (actor, weekStartDateKey, saved) => {
  assertMonthWeekPeriodKey(weekStartDateKey);
  const eligibility = await weeklyAccess(actor);
  const { accessMode } = eligibility;
  const record = saved ?? await getMyWeeklyCheckin({
    clientId: actor.id, clientRole: actor.role, weekStartDateKey,
  });
  const review = accessMode === "coaching" && record?.status === "reviewed" && record.trainerReview;
  return {
    weekStartDateKey, accessMode,
    writeMode: writeMode(weekStartDateKey, eligibility.public.status),
    checkinId: record ? String(record._id) : null,
    status: record?.status ?? "draft",
    body: Object.fromEntries(measurements.map(key => [key, record?.body?.[key] ?? null])),
    revision: record?.revision ?? 0,
    correctionCount: record?.correctionCount ?? 0,
    trainerReview: review ? { message: review.message, rating: review.rating ?? null } : null,
  };
};

export const customerWeekHistory = async (actor, weekStartDateKey, query) => {
  assertMonthWeekPeriodKey(weekStartDateKey);
  const { items, page, limit, total } = await listWeeklyCheckinRevisions({
    clientId: actor.id, clientRole: actor.role, weekStartDateKey,
    page: Number(query.page ?? 1), limit: Number(query.limit ?? 20),
  });
  return {
    page, limit, total,
    items: items.map(entry => ({
      action: entry.action, changedAt: entry.changedAt.toISOString(),
      reason: entry.action === "correction" && entry.actorRole === "user" ? entry.reason : "",
      // Bản ghi duyệt và đặt lại sau khi sửa có thể chứa cả đối tượng trainerReview.
      changes: entry.changes.flatMap(({ path, before, after }) => {
        const field = measurementPaths.get(path);
        return field ? [{ field, before: before ?? null, after: after ?? null }] : [];
      }),
    })),
  };
};

export const customerProgress = async (actor, days) => {
  return progressView(await getClientProgress({ clientId: actor.id, days }));
};

export const progressView = ({ range, accessMode, compliance, bodyProgress, wellness }) => {
  const { mealCompliance, habitCompliance } = compliance;
  return {
    range, accessMode, wellness,
    compliance: accessMode === "coaching" ? compliance : { mealCompliance, habitCompliance },
    bodyProgress: Object.fromEntries([...measurements, "waistHipRatio"].map(key => {
      const { current, delta, series } = bodyProgress[key];
      return [key, { current, delta, series }];
    })),
  };
};

export const customerAssessments = async (actor, query) => {
  const { accessMode } = await resolveCustomerDashboardAccess(actor);
  if (accessMode === "blocked") {
    throw progressError(403, "Cần gói tập còn hiệu lực.", "PROGRESS_ENTITLEMENT_REQUIRED");
  }
  if (accessMode !== "coaching") {
    throw progressError(403, "Mục này dành cho khách có HLV.", "COACHING_REQUIRED");
  }
  return assessmentsView(await listBodyAssessments({ actor, query }));
};

export const assessmentsView = ({ items, pagination }) => {
  return {
    ...pagination,
    items: items.map(({ weekStartDateKey, published }) => ({
      weekStartDateKey,
      measuredDateKey: published.measuredDateKey,
      deviceLabel: published.deviceLabel ?? "",
      referenceBasis: published.referenceBasis === "unspecified" ? null : published.referenceBasis || null,
      note: published.note ?? "",
      segments: published.segments,
    })),
  };
};
