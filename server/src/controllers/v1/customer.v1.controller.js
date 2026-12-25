import {
  notificationPreferencesResponse, notificationReadResponse, notificationsReadAllResponse,
  notificationsResponse, packagesResponse, promptEligibilityResponse, todayResponse, trainingResponse,
} from "@htcoaching/contracts";
import { getMyPackages } from "../../services/customerPackages.service.js";
import { getCustomerTraining } from "../../services/customerTraining.service.js";
import {
  listInAppNotifications, markAllNotificationsRead, markNotificationRead,
} from "../../services/inAppNotification.service.js";
import { getNotificationPreference, updateNotificationPreference } from "../../services/notificationPreference.service.js";
import { getTodayDashboard, getTodayProgressPromptEligibility } from "../../services/todayDashboard.service.js";
import { parseDateKey } from "../../utils/dateKey.js";
import { respond } from "./respond.js";

export const getPrompt = respond(promptEligibilityResponse, req => getTodayProgressPromptEligibility(req.user));

export const getToday = respond(todayResponse, async req => {
  const { dateKey } = req.params;
  parseDateKey(dateKey);
  const day = await getTodayDashboard({ userId: req.user.id, dateKey });
  const first = day.sections.schedule.items[0];
  const { dayStatus, completionPercent, moduleProgress } = day.summary;
  return {
    dateKey: day.dateKey,
    timeZone: day.timeZone,
    accessMode: day.accessMode,
    eligibility: { status: day.eligibility.status },
    capabilities: { canViewSources: day.capabilities.canViewSources },
    summary: {
      dayStatus, completionPercent,
      moduleProgress: {
        training: { percent: moduleProgress.training.percent },
        nutrition: { percent: moduleProgress.nutrition.percent },
        journal: { percent: moduleProgress.journal.percent },
      },
    },
    nextSchedule: first ? {
      startTime: first.startTime, endTime: first.endTime,
      exerciseType: first.exerciseType, notes: first.notes,
    } : null,
    partialErrors: day.partialErrors.map(({ section }) => section),
  };
});

export const getTraining = respond(trainingResponse, async req => {
  const { orders, checkins, total } = await getCustomerTraining(req.user.id, { limit: Number(req.query.limit ?? 100) });
  return {
    packages: orders.map(order => ({
      package: order.package ?? "", sessions: order.sessions ?? null, totalSessions: order.totalSessions ?? null,
    })),
    checkins: checkins.map(item => ({
      package: item.package, time: item.time.toISOString(), muscle: item.muscle,
      note: item.note ?? "", remainingSessions: item.remainingSessions,
    })),
    total,
  };
});

export const getPackages = respond(packagesResponse, req => getMyPackages(req.user.id));

const notificationDto = item => ({
  id: String(item._id), title: item.title, missingFields: item.missingFields,
  createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() ?? null,
});

export const listNotifications = respond(notificationsResponse, async req => {
  const { status = "all", page = 1, limit = 20 } = req.query;
  const result = await listInAppNotifications({ recipientId: req.user.id, status, page: Number(page), limit: Number(limit) });
  return { items: result.items.map(notificationDto), unreadCount: result.unreadCount, pagination: result.pagination };
});

export const readNotification = respond(notificationReadResponse, async req =>
  notificationDto(await markNotificationRead({ recipientId: req.user.id, notificationId: req.params.notificationId })));

export const readAllNotifications = respond(notificationsReadAllResponse, req =>
  markAllNotificationsRead({ recipientId: req.user.id }));

export const getPreferences = respond(notificationPreferencesResponse, req =>
  getNotificationPreference(req.user.id, { role: req.user.role }));

export const updatePreferences = respond(notificationPreferencesResponse, req => {
  const { expectedRevision, inAppEnabled, comments, journal, weekly, morningHealthEmail, checkinEmail } = req.body;
  const input = { inAppEnabled, comments, journal, weekly };
  if (morningHealthEmail !== undefined) input.morningHealthEmail = morningHealthEmail;
  if (checkinEmail !== undefined) input.checkinEmail = checkinEmail;
  return updateNotificationPreference({
    recipientId: req.user.id, role: req.user.role, expectedRevision, input,
  });
});
