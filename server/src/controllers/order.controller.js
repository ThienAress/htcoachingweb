import mongoose from "mongoose";
import Order from "../models/Order.js";
import { sendMail } from "../utils/sendMail.js";
import Checkin from "../models/Checkin.js";
import Contract from "../models/Contract.js";
import AuditLog from "../models/AuditLog.js";
import jwt from "jsonwebtoken";
import { listCheckinOrders } from "../services/checkinQueries.service.js";
import { trackDbQuery } from "../observability/queryTelemetry.js";
import { incrementMetric } from "../observability/metrics.js";
import { safeLog } from "../utils/safeLogger.js";
import { isTodayPlatformEnabled } from "../config/todayPlatform.js";
import {
  syncDailyJournalRetentionForClient,
} from "../services/dailyJournalRetentionPolicy.service.js";
import {
  assertConversionOriginAvailable,
  normalizeConversionOriginPersistenceError,
  resolveConversionOrigin,
} from "../services/conversionOrigin.service.js";
import {
  SERVICE_ACCESS_POLICY_VERSION,
  SERVICE_ACCESS_TIERS,
  createServiceEntitlementSnapshot,
} from "../constants/serviceAccessPolicies.js";
import { resolveOrderCoach } from "../services/effectiveCoach.service.js";
import {
  acquireTrainerCapacity,
  orderClientChanged,
  orderError,
  reserveOrderClient,
} from "../services/orderClient.service.js";
import { errorHandler } from "../middlewares/errorHandler.js";

const syncOrderDailyJournalRetention = async ({
  clientId,
  coachingEndedAt = null,
  source,
}) => {
  if (!isTodayPlatformEnabled()) {
    return { updated: 0, state: "feature_disabled" };
  }

  try {
    return await syncDailyJournalRetentionForClient({
      clientId,
      coachingEndedAt,
    });
  } catch (error) {
    incrementMetric("daily_journal.retention_sync_failures");
    safeLog.error("daily_journal.retention_sync_failed", error, {
      source,
      hasEndTimestamp: Boolean(coachingEndedAt),
    });
    return { updated: 0, state: "sync_failed" };
  }
};

export const createOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { name, email } = req.body;

    if (!email || !name) {
      return res.status(400).json({
        success: false,
        message: "Thiếu email",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    let trainerId = req.isAdmin ? req.body.trainerId || null : req.user.id;
    let order;
    await session.withTransaction(async () => {
      if (!trainerId) {
        ({ trainerId } = await resolveOrderCoach({
          order: { trainerId: null },
          session,
        }));
      }
      const conversionOrigin = await resolveConversionOrigin({
        originBookingId: req.body.originBookingId,
        originContactMessageId: req.body.originContactMessageId,
        isAdmin: req.user.role === "admin",
        session,
      });
      await assertConversionOriginAvailable({
        Model: Order,
        conversionOrigin,
        session,
      });

      const user = await reserveOrderClient({ name, email: normalizedEmail, trainerId, session });
      const details = {
        name: req.body.name,
        email: normalizedEmail,
        phone: req.body.phone || "",
        package: req.body.package,
        gym: req.body.gym,
        schedule: req.body.schedule,
        note: req.body.note || "",
      };

      // Lần gửi trước đã lưu nhưng màn hình chưa nhận được trả lời: trả lại đơn đang chờ, không tạo thêm đơn giống hệt.
      const waiting = await Order.find({
        userId: user._id,
        trainerId,
        status: "pending",
        sessions: Number(req.body.sessions),
      }).session(session);
      order = waiting.find((item) =>
        Object.entries(details).every(([key, value]) => String(item[key] ?? "").trim() === String(value).trim()),
      );
      if (order) return;

      [order] = await Order.create(
        [{
          ...details,
          userId: user._id,
          trainerId,
          sessions: Number(req.body.sessions),
          totalSessions: Number(req.body.sessions),
          ...conversionOrigin,
        }],
        { session },
      );
    });
    if (order.status === "approved" && order.sessions > 0) {
      await syncOrderDailyJournalRetention({
        clientId: order.userId,
        source: "order_create",
      });
    }

    res.json({
      success: true,
      data: order,
      message: "Tạo đơn thành công",
    });
  } catch (err) {
    const normalizedError = normalizeConversionOriginPersistenceError(err);
    const status = normalizedError?.status || normalizedError?.statusCode || 500;
    if (status >= 500) {
      safeLog.error("order.create_failed", normalizedError);
    } else {
      safeLog.warn("order.create_rejected", "Order create rejected", {
        code: normalizedError.code,
      });
    }
    res.status(status).json({
      success: false,
      code: normalizedError?.code || normalizedError?.codeName || "ORDER_CREATE_FAILED",
      message:
        status >= 500 ? "Lỗi tạo đơn" : normalizedError.message,
      ...(normalizedError?.data ? { data: normalizedError.data } : {}),
    });
  } finally {
    await session.endSession();
  }
};

export const getOrders = async (req, res) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 5, 1),
      100,
    );
    const skip = (page - 1) * limit;

    let query = {};
    if (!req.isAdmin) {
      // Trainer chỉ thấy đơn có trainerId là chính họ
      query.trainerId = req.user.id;
    }

    const ordersQuery = Order.find(query)
      .populate("trainerId", "name email")
      .populate("userId", "phone address")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const [total, orders] = await trackDbQuery("order.actor.list", () =>
      Promise.all([Order.countDocuments(query), ordersQuery]),
    );
    const totalPages = Math.ceil(total / limit) || 1;

    res.json({
      success: true,
      data: {
        orders,
        total,
        page,
        totalPages,
      },
    });
  } catch (err) {
    return errorHandler(err, req, res);
  }
};

export const getCheckinOrderOptions = async (req, res) => {
  try {
    const orders = await listCheckinOrders(req.user, req.query);
    return res.json({ success: true, data: orders });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Không thể tải danh sách khách hàng check-in",
    });
  }
};

export const approveOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const entitlementPolicySnapshot = createServiceEntitlementSnapshot(
      SERVICE_ACCESS_TIERS.COACHING_CUSTOMER,
    );
    let order;
    await session.withTransaction(async () => {
      const pendingOrder = await Order.findOne({
        _id: req.params.id,
        status: "pending",
      }).session(session);
      if (!pendingOrder) return;

      const updateData = {
        status: "approved",
        approvedAt: new Date(),
        entitlementPolicyVersion: SERVICE_ACCESS_POLICY_VERSION,
        entitlementPolicySnapshot,
      };
      if (!pendingOrder.trainerId) {
        const { trainerId } = await resolveOrderCoach({
          order: pendingOrder,
          session,
        });
        updateData.trainerId = trainerId;
        if (pendingOrder.userId) {
          await acquireTrainerCapacity({
            trainerId,
            clientId: pendingOrder.userId,
            session,
          });
        }
      }
      order = await Order.findOneAndUpdate(
        {
          _id: pendingOrder._id,
          status: "pending",
          updatedAt: pendingOrder.updatedAt,
        },
        { $set: updateData },
        { returnDocument: "after", session },
      );
    });

    if (!order) {
      // Kiểm tra đơn có tồn tại không
      const exists = await Order.findById(req.params.id);
      if (!exists) {
        return res.status(404).json({ success: false, message: "Không tìm thấy đơn" });
      }
      return res.status(400).json({ success: false, message: `Không thể xác nhận đơn ở trạng thái "${exists.status}"` });
    }

    // 👉 gửi mail (không được để crash)
    try {
      await sendMail(order.email, "Xác nhận lịch tập", order);
    } catch (mailErr) {
      safeLog.error("order.mail_failed", mailErr);
    }
    await syncOrderDailyJournalRetention({
      clientId: order.userId,
      source: "order_approve",
    });

    res.json({
      success: true,
      data: order,
      message: "Đã xác nhận đơn",
    });
  } catch (err) {
    safeLog.error("order.approve_failed", err);
    const status = err?.status || err?.statusCode || 500;
    res.status(status).json({
      success: false,
      code: err?.code || err?.codeName || "ORDER_APPROVE_FAILED",
      message: status >= 500 ? "Lỗi xác nhận đơn" : err.message,
    });
  } finally {
    await session.endSession();
  }
};

export const updateOrder = async (req, res) => {
  try {
    const ownerFilter = req.isAdmin
      ? { _id: req.params.id }
      : { _id: req.params.id, trainerId: req.user.id };
    const order = await Order.findOne(ownerFilter).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: "Không tìm thấy đơn" });
    }
    if (
      !req.isAdmin &&
      !["pending", "approved"].includes(order.status)
    ) {
      return res.status(400).json({
        success: false,
        code: "ORDER_NOT_EDITABLE",
        message: "Chỉ có thể sửa đơn đang chờ xác nhận hoặc đang hoạt động",
      });
    }
    // Form mở từ trước có thể giữ số buổi cũ, trong lúc đó khách đã check-in thêm.
    if (
      req.body.sessions !== undefined &&
      req.body.expectedSessions !== undefined &&
      req.body.expectedSessions !== order.sessions
    ) {
      return res.status(409).json({
        success: false,
        code: "ORDER_STATE_CONFLICT",
        message: "Số buổi của gói vừa thay đổi. Vui lòng tải lại rồi sửa.",
      });
    }
    const trainerAssignmentChanged =
      req.isAdmin &&
      req.body.trainerId !== undefined &&
      String(req.body.trainerId || "") !== String(order.trainerId || "");
    const isInitialTrainerAssignment =
      trainerAssignmentChanged &&
      !order.trainerId &&
      Boolean(req.body.trainerId);
    if (trainerAssignmentChanged && !isInitialTrainerAssignment) {
      return res.status(409).json({
        success: false,
        code: "TRAINER_COORDINATION_REQUIRED",
        message:
          "Hãy dùng mục Điều phối HLV để thay đổi huấn luyện viên phụ trách",
      });
    }

    // State transition guard
    const VALID_TRANSITIONS = {
      pending: ["approved", "cancelled"],
      approved: ["completed", "cancelled"],
      completed: [],
      cancelled: [],
    };

    if (req.body.status && req.body.status !== order.status) {
      const allowedStatuses = VALID_TRANSITIONS[order.status] || [];
      if (!allowedStatuses.includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: `Không thể chuyển trạng thái từ "${order.status}" sang "${req.body.status}"`,
        });
      }
    }

    // Whitelist fields cho phép update — ngăn inject field bất ngờ
    const commonFields = [
      "name",
      "email",
      "phone",
      "package",
      "sessions",
      "gym",
      "schedule",
      "note",
    ];
    const allowed = req.isAdmin
      ? [...commonFields, "totalSessions", "trainerId", "status"]
      : order.status === "pending"
        ? commonFields
        : ["name", "phone", "gym", "schedule", "note"];
    const updateData = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updateData[key] = req.body[key];
    }
    if (updateData.email) {
      updateData.email = updateData.email.toLowerCase().trim();
    }
    // Đơn chờ chưa dùng buổi nào, nên đổi số buổi là đổi cả tổng số buổi.
    if (
      order.status === "pending" &&
      updateData.sessions !== undefined &&
      updateData.totalSessions === undefined
    ) {
      updateData.totalSessions = updateData.sessions;
    }

    const nextSessions = updateData.sessions ?? order.sessions;
    const nextTotalSessions = updateData.totalSessions ?? order.totalSessions;
    if (
      !Number.isSafeInteger(nextSessions) ||
      !Number.isSafeInteger(nextTotalSessions) ||
      nextSessions < 0 ||
      nextTotalSessions < 1 ||
      nextSessions > nextTotalSessions
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_ORDER_SESSION_BALANCE",
        message: "Số buổi còn lại phải nằm trong tổng số buổi",
      });
    }
    if (order.status === "pending" && updateData.status === "approved") {
      updateData.approvedAt = new Date();
      updateData.entitlementPolicyVersion = SERVICE_ACCESS_POLICY_VERSION;
      updateData.entitlementPolicySnapshot = createServiceEntitlementSnapshot(
        SERVICE_ACCESS_TIERS.COACHING_CUSTOMER,
      );
    }
    if (isTodayPlatformEnabled()) {
      const lifecycleAt = new Date();
      if (updateData.status === "completed") {
        updateData.completedAt = lifecycleAt;
      }
      if (updateData.status === "cancelled") {
        updateData.cancelledAt = lifecycleAt;
      }
      if (nextSessions === 0 && Number(order.sessions) > 0) {
        updateData.sessionsExhaustedAt = lifecycleAt;
      } else if (nextSessions > 0 && Number(order.sessions) === 0) {
        updateData.sessionsExhaustedAt = null;
      }
    }

    const assignsDefaultLeadOnApproval =
      order.status === "pending" &&
      updateData.status === "approved" &&
      !order.trainerId &&
      !updateData.trainerId;
    const assignsTrainer = isInitialTrainerAssignment || assignsDefaultLeadOnApproval;
    const changesClient = await orderClientChanged(order, updateData.email);
    let updated;
    if (assignsTrainer || changesClient) {
      if (!order.userId && !changesClient) {
        return res.status(409).json({
          success: false,
          code: "ORDER_CLIENT_LINK_REQUIRED",
          message: "Cần liên kết tài khoản khách hàng trước khi phân công HLV",
        });
      }
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          if (assignsDefaultLeadOnApproval) {
            ({ trainerId: updateData.trainerId } = await resolveOrderCoach({
              order,
              session,
            }));
          }
          if (changesClient) {
            const client = await reserveOrderClient({
              name: updateData.name || order.name,
              email: updateData.email,
              trainerId: updateData.trainerId || order.trainerId,
              session,
              exceptOrderId: order._id,
            });
            updateData.userId = client._id;
          } else {
            await acquireTrainerCapacity({
              trainerId: updateData.trainerId,
              clientId: order.userId,
              session,
            });
          }
          updated = await Order.findOneAndUpdate(
            {
              ...ownerFilter,
              ...(assignsTrainer ? { trainerId: null } : {}),
              status: order.status,
              updatedAt: order.updatedAt,
            },
            { $set: updateData },
            { returnDocument: "after", runValidators: true, session },
          );
          if (!updated) {
            // Đơn vừa đổi ở nơi khác: hủy cả tài khoản khách mới tạo trong giao dịch này.
            await session.abortTransaction();
            return;
          }
          if (!assignsTrainer) return;
          await AuditLog.create(
            [{
              actorId: req.user.id,
              actorRole: req.user.role,
              action: "assign_order_trainer",
              targetType: "order",
              targetId: order._id,
              metadata: { toTrainerId: String(updateData.trainerId) },
            }],
            { session },
          );
        });
      } finally {
        await session.endSession();
      }
    } else {
      updated = await Order.findOneAndUpdate(
        {
          ...ownerFilter,
          status: order.status,
          updatedAt: order.updatedAt,
        },
        { $set: updateData },
        {
          returnDocument: "after",
          runValidators: true,
        },
      );
    }
    if (!updated) {
      incrementMetric("financial.conflicts");
      return res.status(409).json({
        success: false,
        code: "ORDER_STATE_CONFLICT",
        message: "Đơn đã thay đổi bởi yêu cầu khác. Vui lòng tải lại.",
      });
    }
    if (
      order.status === "approved" ||
      (updated.status === "approved" && updated.sessions > 0)
    ) {
      await syncOrderDailyJournalRetention({
        clientId: updated.userId,
        coachingEndedAt:
          updated.cancelledAt ||
          updated.completedAt ||
          updated.sessionsExhaustedAt,
        source: "order_update",
      });
    }

    res.json({
      success: true,
      data: updated,
      message: "Cập nhật thành công",
    });
  } catch (err) {
    const status = err?.status || err?.statusCode || 500;
    if (status >= 500) {
      safeLog.error("order.update_failed", err);
    } else {
      safeLog.warn("order.update_rejected", "Order update rejected", {
        code: err.code,
      });
    }
    res.status(status).json({
      success: false,
      code: err?.code || err?.codeName || "ORDER_UPDATE_FAILED",
      message: status >= 500 ? "Lỗi cập nhật đơn" : err.message,
      ...(err?.data ? { data: err.data } : {}),
    });
  }
};

export const deleteOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const orderId = req.params.id;
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session).lean();
      if (!order) {
        throw orderError(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn");
      }
      if (!["pending", "cancelled"].includes(order.status)) {
        throw orderError(
          409,
          "ORDER_DELETE_NOT_ALLOWED",
          "Chỉ có thể xóa đơn pending hoặc cancelled",
        );
      }

      const hasCheckins = await Checkin.exists({ orderId }).session(session);
      const hasContract = await Contract.exists({ orderId }).session(session);
      if (hasCheckins || hasContract) {
        throw orderError(
          409,
          "ORDER_HAS_DEPENDENCIES",
          "Không thể xóa đơn đã có check-in hoặc hợp đồng",
        );
      }

      const deleted = await Order.deleteOne(
        { _id: orderId, status: order.status },
        { session },
      );
      if (deleted.deletedCount !== 1) {
        incrementMetric("financial.conflicts");
        throw orderError(
          409,
          "ORDER_STATE_CONFLICT",
          "Đơn đã thay đổi bởi yêu cầu khác",
        );
      }

      await AuditLog.create(
        [
          {
            actorId: req.user.id,
            actorRole: req.user.role,
            action: "delete_order",
            targetType: "order",
            targetId: order._id,
            metadata: {
              status: order.status,
              email: order.email,
              sessions: order.sessions,
              totalSessions: order.totalSessions,
            },
            ipAddress: req.ip,
            userAgent: req.get("User-Agent"),
          },
        ],
        { session },
      );
    });

    res.json({
      success: true,
      message: "Đã xóa đơn",
    });
  } catch (err) {
    safeLog.error("order.delete_failed", err);
    const status = err.status || 500;
    res.status(status).json({
      success: false,
      code: err.code || "ORDER_DELETE_FAILED",
      message: status >= 500 ? "Lỗi xóa đơn" : err.message,
    });
  } finally {
    await session.endSession();
  }
};
