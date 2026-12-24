import mongoose from "mongoose";
import Order from "../models/Order.js";
import TrainerSubscription from "../models/TrainerSubscription.js";
import TrainerTransferLock from "../models/TrainerTransferLock.js";
import User from "../models/User.js";
import { resolveDefaultAdminTrainer } from "./defaultAdminTrainer.service.js";
import { getMaxClientsByPlan } from "./trainerPlanCatalog.service.js";

export const orderError = (status, code, message, data = null) =>
  Object.assign(new Error(message), {
    status,
    code,
    ...(data ? { data } : {}),
  });

/** `exceptOrderId` là đơn đang sửa, để khách cũ của chính đơn đó không bị tính vào giới hạn. */
export const acquireTrainerCapacity = async ({ trainerId, clientId, session, exceptOrderId = null }) => {
  if (!mongoose.isValidObjectId(trainerId) || !mongoose.isValidObjectId(clientId)) {
    throw orderError(
      400,
      "INVALID_TRAINER_ASSIGNMENT",
      "Khách hàng hoặc HLV không hợp lệ",
    );
  }
  await TrainerTransferLock.findOneAndUpdate(
    { _id: trainerId },
    { $inc: { revision: 1 } },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
      session,
    },
  );
  const now = new Date();
  const trainer = await User.findById(trainerId)
    .select("role")
    .session(session)
    .lean();
  if (trainer?.role === "admin") {
    const defaultTrainer = await resolveDefaultAdminTrainer({ session });
    if (String(defaultTrainer._id) === String(trainerId)) return;
  }
  const subscription = await TrainerSubscription.findOne({
    userId: trainerId,
    status: "active",
    isActive: true,
    endDate: { $gt: now },
  })
    .select("planCode planTitle")
    .session(session)
    .lean();
  if (!trainer || (trainer.role !== "trainer" && !subscription)) {
    throw orderError(
      409,
      "TARGET_TRAINER_INACTIVE",
      "HLV được chọn không có quyền hoạt động",
    );
  }
  const maxClients = getMaxClientsByPlan(
    subscription?.planCode || subscription?.planTitle || "free",
  );
  if (maxClients < 1) {
    throw orderError(
      409,
      "TARGET_TRAINER_PLAN_INVALID",
      "Không xác định được giới hạn gói của HLV được chọn",
    );
  }
  const existingClientIds = await Order.distinct("userId", {
    trainerId,
    userId: { $ne: null },
    status: { $in: ["pending", "approved"] },
    sessions: { $gt: 0 },
    ...(exceptOrderId ? { _id: { $ne: exceptOrderId } } : {}),
  }).session(session);
  const alreadyManaged = existingClientIds.some(
    (existingClientId) => String(existingClientId) === String(clientId),
  );
  if (!alreadyManaged && existingClientIds.length >= maxClients) {
    const planTitle = subscription?.planTitle || "Miễn phí";
    throw orderError(
      403,
      "TRAINER_CAPACITY_EXCEEDED",
      `Gói "${planTitle}" chỉ cho phép quản lý tối đa ${maxClients} học viên. Hiện tại đã có ${existingClientIds.length} học viên.`,
      {
        currentClients: existingClientIds.length,
        maxClients,
        planTitle,
      },
    );
  }
};

/**
 * Email của đơn đang chờ quyết định gói sẽ vào tài khoản nào. Trả về true khi email vừa đổi,
 * hoặc khi đơn còn gắn với một tài khoản có email khác (đơn bị sửa trước khi có bước này).
 */
export const orderClientChanged = async (order, email) => {
  if (order.status !== "pending" || !email) return false;
  if (email !== order.email?.toLowerCase().trim()) return true;
  const linked = await User.findById(order.userId).select("email").lean();
  return Boolean(linked) && linked.email !== email;
};

/** Khách của đơn mới: dùng tài khoản đã có email này hoặc tạo tài khoản khách, rồi giữ chỗ trong giới hạn của HLV. */
export const reserveOrderClient = async ({ name, email, trainerId, session, exceptOrderId }) => {
  let user = await User.findOne({ email }).session(session);
  if (!user) [user] = await User.create([{ name, email, role: "user" }], { session });
  if (trainerId) await acquireTrainerCapacity({ trainerId, clientId: user._id, session, exceptOrderId });
  return user;
};
