import Checkin from "../models/Checkin.js";
import Order from "../models/Order.js";

// Web phân trang tại chỗ và cần đủ đơn hàng. App chỉ đọc các trường công khai.
export const getCustomerTraining = async (userId, { limit } = {}) => {
  const query = Order.find({ userId });
  if (limit) query.select("package sessions totalSessions").lean();
  const orders = await query;
  const filter = { orderId: { $in: orders.map(order => order._id) } };
  const history = Checkin.find(filter);
  if (!limit) return { orders, checkins: await history.sort({ createdAt: -1 }) };

  const [checkins, total] = await Promise.all([
    history.select("-_id package time muscle note remainingSessions")
      .sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
    Checkin.countDocuments(filter),
  ]);
  return { orders, checkins, total };
};
