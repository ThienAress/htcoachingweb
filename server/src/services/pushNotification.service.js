import AuthSession from "../models/AuthSession.js";
import PushDevice from "../models/PushDevice.js";
import { safeLog } from "../utils/safeLogger.js";
import { activeSessions } from "./authSessionDevices.service.js";

const EXPO_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const BATCH_SIZE = 100;
let testFetch = null;

export const setPushFetchForTests = adapter => {
  if (process.env.NODE_ENV !== "test") throw new Error("Chỉ dùng trong kiểm thử.");
  testFetch = adapter;
};

const logFailure = count =>
  safeLog.warn("push_delivery_failed", "Chưa gửi được thông báo đến thiết bị.", { count });

const handleTickets = async (devices, tickets) => {
  if (!Array.isArray(tickets) || tickets.length !== devices.length) {
    logFailure(devices.length);
    return;
  }
  const disabled = [];
  let failures = 0;
  for (const [index, ticket] of tickets.entries()) {
    if (ticket?.status === "ok") continue;
    if (ticket?.details?.error === "DeviceNotRegistered") {
      // Mã có thể đã chuyển sang phiên khác trong khi đợi Expo.
      const { _id, userId, authSessionId, expoPushToken, lastSeenAt } = devices[index];
      disabled.push({ _id, userId, authSessionId, expoPushToken, lastSeenAt });
    } else {
      failures++;
    }
  }
  if (disabled.length) {
    await PushDevice.updateMany({ $or: disabled }, { $set: { enabled: false } });
  }
  if (failures) logFailure(failures);
};

export const sendExpoBatches = async (devices, { notificationId, route }) => {
  const send = process.env.NODE_ENV === "test" ? testFetch : globalThis.fetch;
  if (!send) return;
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (process.env.EXPO_ACCESS_TOKEN) {
    headers.Authorization = "Bearer " + process.env.EXPO_ACCESS_TOKEN;
  }
  for (let start = 0; start < devices.length; start += BATCH_SIZE) {
    const batch = devices.slice(start, start + BATCH_SIZE);
    const messages = batch.map(({ expoPushToken }) => ({
      to: expoPushToken,
      title: "HT Coaching",
      body: "Bạn có thông báo mới",
      data: { notificationId, route },
    }));
    try {
      const response = await send(EXPO_ENDPOINT, {
        method: "POST", headers, body: JSON.stringify(messages), signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        logFailure(batch.length);
        continue;
      }
      const { data } = await response.json();
      await handleTickets(batch, data);
    } catch {
      logFailure(batch.length);
    }
  }
};

const mobileRoute = ({ type, deepLink }, mealDateKey) => {
  if (type === "coaching_comment_created" && /^\d{4}-\d{2}-\d{2}$/.test(mealDateKey)) {
    return "/meals?dateKey=" + mealDateKey;
  }
  if (type === "weekly_reviewed") {
    const week = /^\/dashboard\/today\/(\d{4}-\d{2}-\d{2})\/journal#weekly-report$/.exec(deepLink)?.[1];
    if (week) return "/journal?dateKey=" + week + "&section=weekly";
  }
  if (type === "body_assessment_published" && deepLink === "/dashboard/progress#composition") {
    return "/progress?section=composition";
  }
  return "/notifications";
};

const sendTo = async (recipientId, message) => {
  if (process.env.NODE_ENV === "test" && !testFetch) return;
  try {
    const activeIds = await AuthSession.distinct("_id", activeSessions(recipientId));
    if (!activeIds.length) return;
    const devices = await PushDevice.find({
      userId: recipientId, enabled: true, authSessionId: { $in: activeIds },
    }).select("+expoPushToken").lean();
    await sendExpoBatches(devices, message);
  } catch {
    logFailure(1);
  }
};

export const dispatchPush = (notification, mealDateKey) => sendTo(notification.recipientId, {
  notificationId: String(notification._id), route: mobileRoute(notification, mealDateKey),
});

/** Hợp đồng chưa có loại thông báo riêng trong app, nên chỉ đẩy tới máy và mở thẳng hợp đồng. */
export const dispatchContractPush = ({ _id, clientId }) => sendTo(clientId, {
  notificationId: String(_id), route: "/contracts?id=" + _id,
});
