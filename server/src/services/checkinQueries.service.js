import Checkin from "../models/Checkin.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { trackDbQuery } from "../observability/queryTelemetry.js";
import { getVietnamDateKey, getVietnamDayRangeUtc } from "../utils/dateKey.js";
import { escapeRegex } from "../utils/escapeRegex.js";
import { effectiveCoachOrderFilter } from "./effectiveCoach.service.js";

export const listCheckinOrders = async (actor, filters, { forApp = false } = {}) => {
  const search = String(filters.search || "").trim().slice(0, 50);
  const limit = Math.min(Math.max(Number(filters.limit) || 30, 1), 50);
  const scope = actor.role === "admin"
    ? await effectiveCoachOrderFilter({ trainerId: actor.id })
    : { trainerId: actor.id };
  const query = { status: "approved", sessions: { $gt: 0 }, ...scope };
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$and = [{ $or: [{ name: regex }, { email: regex }] }];
  }

  const found = await trackDbQuery("order.checkin_options", () => Order.find(query)
    .select(forApp ? "name package sessions userId" : "name email phone createdAt package sessions totalSessions trainerId userId")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean());
  // Khách đã xóa tài khoản thì gói chỉ còn là chứng từ, không chọn để check-in được nữa.
  const clients = found.flatMap(({ userId }) => userId ? [userId] : []);
  const alive = new Set((await User.distinct("_id", { _id: { $in: clients } })).map(String));
  const orders = found.flatMap(({ userId, ...order }) => !userId || alive.has(String(userId)) ? [order] : []);
  if (!forApp || !orders.length) return orders;

  // H02 cảnh báo buổi thứ hai trong ngày. Chỉ lấy mốc giờ của các gói
  // đã qua bộ lọc phân công, không ghép khách theo tên hay email.
  const { start, end } = getVietnamDayRangeUtc(getVietnamDateKey());
  const today = await Checkin.aggregate([
    { $match: { orderId: { $in: orders.map(order => order._id) }, time: { $gte: start, $lt: end } } },
    { $group: { _id: "$orderId", latest: { $max: "$time" } } },
  ]);
  const latest = new Map(today.map(item => [String(item._id), item.latest]));
  return orders.map(order => ({ ...order, checkedInTodayAt: latest.get(String(order._id)) }));
};

export const listCheckins = async (actor, filters, { forApp = false } = {}) => {
  const page = Math.max(parseInt(filters.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(filters.limit, 10) || 10, 1), 100);
  const { search, month, year } = filters;
  const query = {};
  if (actor.role !== "admin") {
    const orders = await Order.find({ trainerId: actor.id }).select("_id").lean();
    query.orderId = { $in: orders.map(order => order._id) };
  }
  if (search && search.trim()) {
    query.name = { $regex: escapeRegex(search, 50), $options: "i" };
  }
  if (month && year) {
    // Tháng tính theo giờ Việt Nam, vì máy chủ chạy giờ quốc tế.
    const firstDay = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const nextFirstDay = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    query.time = {
      $gte: getVietnamDayRangeUtc(firstDay).start,
      $lt: getVietnamDayRangeUtc(nextFirstDay).start,
    };
  }
  const total = await Checkin.countDocuments(query);
  const items = Checkin.find(query).sort({ time: -1 }).skip((page - 1) * limit).limit(limit);
  if (forApp) items.select("name package time muscle note remainingSessions").sort({ _id: -1 }).lean();
  return {
    checkins: await items,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};
