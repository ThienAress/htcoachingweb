import TrainerSubscription from "../models/TrainerSubscription.js";

// Chỉ nhận người dùng đã được tải lại từ DB. Quyền qua gói có thể hết hạn
// giữa hai lần gọi, vì vậy không lưu kết quả vào phiên hay access token.
export const resolveTrainerAccess = async ({ id, role }, { now = new Date(), includePlan = false } = {}) => {
  if (role === "admin" || role === "trainer") return { isAdmin: role === "admin" };

  const query = TrainerSubscription.findOne({ userId: id, isActive: true, endDate: { $gt: now } });
  const subscription = await (includePlan ? query : query.select("_id").lean());
  if (!subscription) return null;
  return { isAdmin: false, trainerSubscription: subscription };
};
