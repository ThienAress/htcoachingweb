import mongoose from "mongoose";
import { isTodayPlatformEnabled } from "../config/todayPlatform.js";
import Checkin from "../models/Checkin.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { incrementMetric } from "../observability/metrics.js";
import { safeLog } from "../utils/safeLogger.js";
import { sendCheckinMail } from "../utils/sendMail.js";
import { syncDailyJournalRetentionForClient } from "./dailyJournalRetentionPolicy.service.js";
import { isCheckinEmailEnabled } from "./notificationPreference.service.js";

const failure = (status, code, message) =>
  Object.assign(new Error(message), { status, code, expose: true });
const missing = () => failure(404, "TRAINING_CHECKIN_NOT_FOUND", "Không tìm thấy checkin");
const unavailable = () => failure(400, "CHECKIN_ORDER_UNAVAILABLE",
  "Đơn hàng chưa được xác nhận hoặc đã hết buổi tập vui lòng liên hệ Admin");

const parseTime = input => {
  const time = input ? new Date(input) : new Date();
  if (Number.isNaN(time.getTime())) {
    throw failure(400, "CHECKIN_TIME_INVALID", "Thời gian không hợp lệ");
  }
  return time;
};

const orderScope = (actor, orderId) =>
  actor.role === "admin" ? { _id: orderId } : { _id: orderId, trainerId: actor.id };

// Lần thử lại vẫn phải thuộc gói đang phụ trách, kể cả sau khi chuyển HLV
// hoặc khi chỉ mục duy nhất xử lý cuộc đua giữa hai giao dịch.
const findReplay = async (actor, key, session) => {
  const checkin = await Checkin.findOne(key).session(session);
  if (!checkin) return null;
  if (actor.role !== "admin" && !await Order.exists(orderScope(actor, key.orderId)).session(session)) {
    throw failure(403, "CHECKIN_ORDER_FORBIDDEN", "Bạn không phụ trách gói tập này.");
  }
  return { checkin, idempotentReplay: true };
};

const record = async (actor, key, fields, session) => {
  const previous = await findReplay(actor, key, session);
  if (previous) return previous;

  const scope = orderScope(actor, key.orderId);
  const order = await Order.findOneAndUpdate(
    { ...scope, status: "approved", sessions: { $gt: 0 } },
    { $inc: { sessions: -1 } },
    { returnDocument: "after", session },
  );
  if (!order) {
    if (actor.role !== "admin" && !await Order.exists(scope).session(session)) {
      throw failure(403, "CHECKIN_ORDER_FORBIDDEN", "Bạn không phụ trách gói tập này.");
    }
    throw unavailable();
  }
  // Khách đã xóa tài khoản: gói chỉ còn giữ làm chứng từ, không trừ buổi nữa.
  if (order.userId && !await User.exists({ _id: order.userId }).session(session)) throw unavailable();
  if (order.sessions === 0 && isTodayPlatformEnabled()) {
    order.sessionsExhaustedAt = new Date();
    await order.save({ session });
    await syncDailyJournalRetentionForClient({
      clientId: order.userId, coachingEndedAt: order.sessionsExhaustedAt, session,
    });
  }
  const details = {
    name: order.name, package: order.package, remainingSessions: order.sessions, ...fields,
  };
  const [checkin] = await Checkin.create([{ ...key, ...details }], { session });
  return { checkin, order, details, idempotentReplay: false };
};

export const recordCheckin = async (actor, { orderId, clientRequestId, time, muscle, note }) => {
  const fields = { time: parseTime(time), muscle, note };
  const key = { orderId, clientRequestId };
  let result;
  try {
    result = await mongoose.connection.transaction(session => record(actor, key, fields, session));
  } catch (error) {
    if (error.code === 11000) result = await findReplay(actor, key, null);
    if (!result) {
      incrementMetric("checkin.transaction_aborts");
      throw error;
    }
  }

  if (result.idempotentReplay) {
    incrementMetric("checkin.idempotency_hits");
  } else {
    try {
      if (await isCheckinEmailEnabled(result.order.userId)) {
        await sendCheckinMail(result.order.email, result.details);
      }
    } catch {
      safeLog.error("checkin.mail_failed", new Error("Không gửi được email check-in"));
    }
  }
  return { checkin: result.checkin, idempotentReplay: result.idempotentReplay };
};

export const editCheckin = async (actor, id, { time, muscle, note }) => {
  const checkin = await Checkin.findById(id).select("orderId").lean();
  if (!checkin) throw missing();
  if (actor.role !== "admin" && !await Order.exists(orderScope(actor, checkin.orderId))) {
    throw failure(403, "CHECKIN_EDIT_FORBIDDEN", "Không có quyền sửa checkin này");
  }

  const fields = {};
  if (muscle !== undefined) fields.muscle = muscle;
  if (note !== undefined) fields.note = note;
  if (time !== undefined) fields.time = parseTime(time);
  const updated = await Checkin.findByIdAndUpdate(id, fields, { returnDocument: "after", runValidators: true });
  if (!updated) throw missing();
  return updated;
};

export const removeCheckin = async (actor, id, { platform = "web", requireRefund = false } = {}) => {
  if (actor.role !== "admin") throw failure(403, "FORBIDDEN", "Chỉ quản trị viên được xóa check-in.");
  const { checkinId, orderId, refunded } = await mongoose.connection.transaction(async session => {
    const checkin = await Checkin.findOneAndDelete({ _id: id }).select("orderId").session(session);
    if (!checkin) throw missing();

    const update = { $inc: { sessions: 1 } };
    if (isTodayPlatformEnabled()) update.$set = { sessionsExhaustedAt: null };
    const restored = await Order.findOneAndUpdate(
      // Gói cũ chưa ghi tổng số buổi thì vẫn cộng trả, vì lúc check-in đã trừ thật.
      { _id: checkin.orderId, $or: [{ totalSessions: null }, { $expr: { $lt: ["$sessions", "$totalSessions"] } }] },
      update, { session, returnDocument: "after" },
    );
    if (!restored && requireRefund) {
      throw failure(409, "CHECKIN_REFUND_UNAVAILABLE", "Chưa thể hoàn buổi tập. Vui lòng kiểm tra lại gói.");
    }
    if (restored && isTodayPlatformEnabled()) {
      await syncDailyJournalRetentionForClient({ clientId: restored.userId, session });
    }
    return { checkinId: checkin.id, orderId: String(checkin.orderId), refunded: Boolean(restored) };
  });
  safeLog.security("checkin.deleted", { actorId: String(actor.id), checkinId, orderId, platform });
  incrementMetric("checkin.deleted");
  return { refunded };
};
