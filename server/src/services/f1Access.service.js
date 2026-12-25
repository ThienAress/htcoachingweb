import TrainerSubscription from "../models/TrainerSubscription.js";
import { getTrainerPlan } from "./trainerPlanCatalog.service.js";

/** HLV cần gói còn hạn có mở khu F1. Chỉ có vai trò HLV thì chưa đủ. */
export const hasF1Entitlement = async ({ id, role }, knownSubscription = null) => {
  if (role === "admin") return true;
  const subscription =
    knownSubscription ||
    (await TrainerSubscription.findOne({
      userId: id,
      isActive: true,
      endDate: { $gt: new Date() },
    }).lean());
  const plan = getTrainerPlan(subscription?.planCode || subscription?.planTitle);
  return Boolean(plan?.entitlements.f1CrmAi);
};
