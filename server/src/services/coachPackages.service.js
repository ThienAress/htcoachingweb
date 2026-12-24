import mongoose from "mongoose";
import Order from "../models/Order.js";
import { trainingState } from "./customerPackages.service.js";
import { effectiveCoachOrderFilter } from "./effectiveCoach.service.js";
import { reserveOrderClient } from "./orderClient.service.js";

const fail = (status, code, userMessage) => Object.assign(new Error(code), { status, code, userMessage });
const itemFields = "name package status sessions totalSessions createdAt completedAt cancelledAt sessionsExhaustedAt";
const detailFields = itemFields + " userId email phone gym schedule note updatedAt";
const finished = { $or: [{ status: { $in: ["completed", "cancelled"] } }, { status: "approved", sessions: 0 }] };
const open = { $or: [{ status: "pending" }, { status: "approved", sessions: { $ne: 0 } }] };

function itemView(order) {
  return {
    id: String(order._id), name: order.name ?? "", package: order.package ?? "", ...trainingState(order),
    sessions: order.sessions ?? null, totalSessions: order.totalSessions ?? null, createdAt: order.createdAt.toISOString(),
  };
}

function detailView(order) {
  const item = itemView(order);
  const { userId, email, phone, gym, schedule, note, updatedAt } = order;
  return {
    ...item, email: email ?? "", phone: phone ?? "", gym: gym ?? "", schedule: schedule ?? "", note: note ?? "",
    // Hồ sơ khách chỉ mở được khi gói đang tập.
    client: item.state === "active" && userId ? { id: String(userId), name: item.name } : null,
    updatedAt: updatedAt.toISOString(),
  };
}

export async function listCoachPackages(actor) {
  const scope = await effectiveCoachOrderFilter({ trainerId: actor.id });
  const [current, ended] = await Promise.all([
    Order.find({ $and: [scope, open] }).select(itemFields).sort({ createdAt: -1, _id: -1 }).limit(1000).lean(),
    Order.find({ $and: [scope, finished] }).select(itemFields).sort({ updatedAt: -1, _id: -1 }).limit(100).lean(),
  ]);
  return [...current, ...ended].map(itemView);
}

async function ownPackage(actor, id, session = null) {
  const scope = await effectiveCoachOrderFilter({ trainerId: actor.id, session });
  const order = await Order.findOne({ $and: [{ _id: id }, scope] }).select(detailFields).session(session).lean();
  if (!order) throw fail(404, "COACH_PACKAGE_NOT_FOUND");
  return order;
}

export const readCoachPackage = async (actor, { id }) => detailView(await ownPackage(actor, id));

const same = (order, input) => Object.entries(input).every(([key, value]) => (order[key] ?? "") === value);

/** Chạy trong một giao dịch, đổi lỗi giới hạn khách thành câu dành cho chính HLV. */
async function write(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } catch (error) {
    if (error.code !== "TRAINER_CAPACITY_EXCEEDED") throw error;
    throw fail(409, error.code, "Gói HLV của bạn quản lý tối đa " + error.data.maxClients +
      " khách và hiện đã đủ. Khi một khách tập hết buổi, bạn sẽ thêm được khách mới.");
  } finally {
    await session.endSession();
  }
}

/** Gói luôn ở trạng thái chờ, chỉ quản trị viên kích hoạt. Gửi lại đúng nội dung khi gói còn chờ thì nhận lại gói cũ. */
export async function createCoachPackage(actor, input) {
  return write(async session => {
    const { name, email } = input;
    const { _id: userId } = await reserveOrderClient({ name, email, trainerId: actor.id, session });
    const waiting = await Order.find({ trainerId: actor.id, userId, status: "pending" }).select(detailFields).session(session).lean();
    const sent = waiting.find(order => same(order, input));
    if (sent) return { created: false, item: detailView(sent) };
    const [order] = await Order.create([{ ...input, userId, trainerId: actor.id, totalSessions: input.sessions }], { session });
    return { created: true, item: detailView(order) };
  });
}

export async function editCoachPackage(actor, { id }, { updatedAt, ...input }) {
  return write(async session => {
    const order = await ownPackage(actor, id, session);
    // Lần gửi trước đã lưu nhưng app chưa nhận được trả lời.
    if (same(order, input)) return detailView(order);
    if (!["pending", "approved"].includes(order.status)) throw fail(409, "ORDER_NOT_EDITABLE");
    const pending = order.status === "pending";
    if (+order.updatedAt !== Date.parse(updatedAt) || (!pending && "email" in input)) throw fail(409, "ORDER_STATE_CONFLICT");
    const change = { ...input };
    if ("sessions" in input) change.totalSessions = input.sessions;
    // Đổi email khi còn chờ là đổi sang tài khoản khác, nên phải gắn lại khách và kiểm lại giới hạn.
    if ("email" in input && input.email !== order.email) {
      change.userId = (await reserveOrderClient({ ...input, trainerId: actor.id, session, exceptOrderId: order._id }))._id;
    }
    const saved = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status, updatedAt: order.updatedAt }, { $set: change },
      { returnDocument: "after", runValidators: true, session },
    ).select(detailFields).lean();
    if (!saved) throw fail(409, "ORDER_STATE_CONFLICT");
    return detailView(saved);
  });
}
