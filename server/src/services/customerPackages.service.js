import FitnessSubscription from "../models/FitnessSubscription.js";
import Order from "../models/Order.js";
import TrainerSubscription from "../models/TrainerSubscription.js";
import { getTrainerPlan } from "./trainerPlanCatalog.service.js";

const newest = { createdAt: -1, _id: -1 };
const limit = 50;
const iso = date => date?.toISOString() ?? null;

export function trainingState({ status = "pending", sessions, sessionsExhaustedAt, completedAt, cancelledAt }) {
  const used = status === "approved" && sessions === 0;
  const state = used || status === "completed" ? "finished" : status === "approved" ? "active" : status;
  return { state, endAt: iso(state === "finished" ? sessionsExhaustedAt ?? completedAt : state === "cancelled" ? cancelledAt : null) };
}

function trainingPackage(order) {
  const { _id, package: name, trainerId, sessions, totalSessions, createdAt } = order;
  return {
    id: String(_id), name: name ?? "", coachName: trainerId?.name ?? null, ...trainingState(order),
    sessions: sessions ?? null, totalSessions: totalSessions ?? null, createdAt: createdAt.toISOString(),
  };
}

function subscriptionPackage({ _id, planTitle, billingCycle, status, endDate, cancelledAt, supersededAt }) {
  // Gói quá hạn có thể chưa được lịch dọn hằng ngày đổi trạng thái.
  const state = status === "superseded" ? "replaced" : status === "active" && endDate <= new Date() ? "expired" : status;
  const endAt = state === "replaced" ? supersededAt : state === "cancelled" ? cancelledAt : endDate;
  return { id: String(_id), name: planTitle, billingCycle, state, endAt: iso(endAt) };
}

/** Cùng nguồn với tab Đơn hàng trong Tài khoản trên web, bỏ giá và thông tin liên hệ. */
export async function getMyPackages(userId) {
  const plans = Model => Model.find({ userId })
    .select("planCode planTitle billingCycle status endDate cancelledAt supersededAt").sort(newest).limit(limit).lean();
  const [orders, fitness, coach] = await Promise.all([
    Order.find({ userId })
      .select("package status sessions totalSessions trainerId createdAt completedAt cancelledAt sessionsExhaustedAt")
      .populate("trainerId", "name").sort(newest).limit(limit).lean(),
    plans(FitnessSubscription), plans(TrainerSubscription),
  ]);
  return {
    training: orders.map(trainingPackage),
    fitness: fitness.map(subscriptionPackage),
    coach: coach.map(item => {
      const plan = getTrainerPlan(item.planCode || item.planTitle);
      return { ...subscriptionPackage(item), maxClients: plan?.maxClients ?? 0, f1: !!plan?.entitlements.f1CrmAi };
    }),
  };
}
