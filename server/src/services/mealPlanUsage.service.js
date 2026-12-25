import User from "../models/User.js";
import { getServiceAccessPolicy } from "../constants/serviceAccessPolicies.js";
import { resolveServiceAccessTier } from "./serviceAccessPolicy.service.js";

export async function mealPlanUsage(actor, { spend = false, remaining, reviewedAt } = {}) {
  const tier = await resolveServiceAccessTier(actor);
  const policy = getServiceAccessPolicy("meal_plan", tier);
  if (policy.mode === "unlimited") {
    return { access: "unlimited", tier, generationCount: 0, maxGenerations: null };
  }

  const maxGenerations = policy.limit;
  if (spend) {
    // Dữ liệu cũ thiếu bộ đếm được tính từ 0. App kiểm luôn phiên bản điều kiện ăn.
    const filter = { _id: actor.id, $or: [
      { mealPlanGenerations: { $lt: maxGenerations } }, { mealPlanGenerations: { $exists: false } },
    ] };
    if (remaining !== undefined) {
      filter.$expr = { $eq: [{ $ifNull: ["$mealPlanGenerations", 0] }, maxGenerations - remaining] };
      filter["mealPlanPreferences.reviewedAt"] = new Date(reviewedAt);
    }
    const updated = await User.findOneAndUpdate(filter, { $inc: { mealPlanGenerations: 1 } }, {
      returnDocument: "after", runValidators: true,
    }).select("mealPlanGenerations");
    if (updated) return { access: "trial", tier, generationCount: updated.mealPlanGenerations, maxGenerations };
  }
  const user = await User.findById(actor.id).select("mealPlanGenerations").lean();
  if (!user) throw Object.assign(new Error("User not found"), { statusCode: 404, code: "USER_NOT_FOUND" });
  return { access: "trial", tier, generationCount: user.mealPlanGenerations || 0, maxGenerations, denied: spend };
}
