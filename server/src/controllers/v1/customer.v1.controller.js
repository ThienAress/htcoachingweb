import {
  notificationPreferencesResponse, notificationReadResponse, notificationsReadAllResponse,
  notificationsResponse, promptEligibilityResponse, todayResponse, trainingResponse,
} from "@htcoaching/contracts";
import { getCustomerTraining } from "../../services/customerTraining.service.js";
import {
  listInAppNotifications, markAllNotificationsRead, markNotificationRead,
} from "../../services/inAppNotification.service.js";
import { getNotificationPreference, updateNotificationPreference } from "../../services/notificationPreference.service.js";
import { getTodayDashboard, getTodayProgressPromptEligibility } from "../../services/todayDashboard.service.js";
import { parseDateKey } from "../../utils/dateKey.js";
import { sendApiError } from "../../utils/sendApiError.js";

const messages = {
  INVALID_DATE_KEY: "Ngày không hợp lệ. Vui lòng chọn lại ngày.",
  NOTIFICATION_NOT_FOUND: "Không tìm thấy thông báo.",
  STALE_NOTIFICATION_PREFERENCE: "Tuỳ chọn đã thay đổi. Vui lòng tải lại rồi thử lại.",
  EMAIL_NOTIFICATION_NOT_ELIGIBLE: "Bạn cần có gói tập còn hiệu lực và được phân công HLV để chỉnh email thông báo.",
};

const respond = (schema, load) => async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const data = await load(req);
    return res.json(schema.parse({ success: true, data }));
  } catch (error) {
    const status = error.statusCode ?? error.status;
    const code = error.codeName ?? error.code;
    if (status >= 400 && status < 500) {
      return sendApiError(res, { status, code }, req.v1Operation, {
        fallbackMessage: Object.hasOwn(messages, code) ? messages[code] : undefined,
      });
    }
    // Không chuyển lỗi Zod/driver có thể chứa giá trị dữ liệu vào log.
    return sendApiError(res, new Error("Customer request failed"), req.v1Operation);
  }
};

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
