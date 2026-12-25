import AuditLog from "../models/AuditLog.js";
import Counter from "../models/Counter.js";
import F1Customer from "../models/F1Customer.js";
import { F1_SOFT_DELETE_RETENTION_DAYS, assertF1CreateQuota } from "./f1CustomerQuota.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const problem = (status, code, message) =>
  Object.assign(new Error(message), { status, code, expose: true });

/** Khách của HLV khác trả cùng một lỗi với khách không tồn tại, để không dò được mã. */
export const ownedF1Customer = async (id, trainerId, { deleted = false } = {}) => {
  const customer = await F1Customer.findOne({ _id: id, assignedTrainerId: trainerId, deletedAt: null });
  if (!customer) throw problem(404, "F1_CUSTOMER_NOT_FOUND", "F1 customer not found");
  if (customer.softDeletedAt && !deleted) throw problem(409, "F1_CUSTOMER_SOFT_DELETED", "F1 customer is deleted");
  return customer;
};

export const generateF1Code = async (session = null) => {
  const counter = await Counter.findOneAndUpdate(
    { key: "f1_customer" },
    { $inc: { value: 1 } },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
      ...(session ? { session } : {}),
    },
  );
  return `F1-${String(counter.value).padStart(4, "0")}`;
};

/** Gọi trong transaction: hạn mức gói, mã F1 và hồ sơ phải cùng thành công hoặc cùng bỏ. */
export const insertF1Customer = async ({ actor, isAdmin = false, fields, session }) => {
  await assertF1CreateQuota({ actor, isAdmin, session });
  const code = await generateF1Code(session);
  const [customer] = await F1Customer.create([{ ...fields, code, createdBy: actor.id }], { session });
  return customer;
};

/** `context` là mã yêu cầu, IP và thiết bị của lần gọi, chỉ để ghi nhật ký kiểm toán. */
const audit = (action, { customer, actor, context }) =>
  AuditLog.create({
    actorId: actor.id,
    actorRole: actor.role === "admin" ? "admin" : "trainer",
    action,
    targetType: "f1_customer",
    targetId: customer._id,
    metadata: { requestId: context.requestId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

export const auditContext = (req) => ({
  requestId: req.id || "",
  ipAddress: req.ip || "",
  userAgent: req.get("user-agent") || "",
});

// Xoá mềm: chỉ ẩn khỏi danh sách và hẹn giờ xoá vĩnh viễn; dữ liệu và ảnh giữ nguyên để khôi phục.
export const softDeleteF1Customer = async (input) => {
  const { customer, actor } = input;
  const now = new Date();
  customer.softDeletedAt = now;
  customer.purgeAt = new Date(now.getTime() + F1_SOFT_DELETE_RETENTION_DAYS * DAY_MS);
  customer.softDeletedBy = actor.id;
  await customer.save();
  await audit("soft_delete_f1_customer", input);
  return customer;
};

export const listDeletedF1Customers = (trainerId = null) =>
  F1Customer.find({
    softDeletedAt: { $ne: null },
    purgeAt: { $gt: new Date() },
    deletionRequestedAt: null,
    deletedAt: null,
    ...(trainerId && { assignedTrainerId: trainerId }),
  })
    .select("code fullName status softDeletedAt purgeAt")
    .sort({ softDeletedAt: -1 })
    .limit(200)
    .lean();

export const restoreDeletedF1Customer = async (input) => {
  const { customer } = input;
  if (!customer.softDeletedAt) {
    throw problem(409, "F1_CUSTOMER_NOT_DELETED", "Khách hàng này chưa bị xóa");
  }
  if (customer.deletionRequestedAt || (customer.purgeAt && customer.purgeAt <= new Date())) {
    throw problem(410, "F1_RESTORE_EXPIRED", "Đã quá thời hạn khôi phục, khách hàng sẽ bị xóa vĩnh viễn");
  }
  customer.softDeletedAt = null;
  customer.purgeAt = null;
  customer.softDeletedBy = null;
  await customer.save();
  await audit("restore_f1_customer", input);
  return customer;
};
