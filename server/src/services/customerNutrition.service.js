import {
  analyzeOtherAllergenText, enrichFoodDatabase, filterFoodsForMealPlan, generateMealPlan, hasMealPlanFoodCoverage,
  mealSuggestionResponse, validateMealPlanPreferences,
} from "@htcoaching/contracts";
import Food from "../models/Food.js";
import { getFoodMarketPriceMap } from "./foodPrice.service.js";
import { getOwnMealPlanPreferences } from "./mealPlanPreference.service.js";
import { mealPlanUsage } from "./mealPlanUsage.service.js";
import { findOwnedSavedMealPlan, savedMealPlanError } from "./savedMealPlanAccess.service.js";
import {
  archiveSavedMealPlan, createSavedMealPlan, renameSavedMealPlan, reviseSavedMealPlan,
} from "./savedMealPlan.service.js";
import { buildCanonicalSavedMealPlan, normalizeSavedMealPlanInput } from "./savedMealPlanSnapshot.service.js";

const problem = (status, code) => savedMealPlanError(status, "Thực đơn chưa khả dụng", code);
const usageDto = ({ tier, maxGenerations, generationCount }) => ({
  tier, serviceKey: "meal_plan", limit: maxGenerations, resetAt: null,
  remaining: maxGenerations === null ? null : Math.max(0, maxGenerations - generationCount),
});

export async function mealSettings(actor, current) {
  const [preferences, access] = await Promise.all([current ?? getOwnMealPlanPreferences(actor.id), mealPlanUsage(actor)]);
  return {
    preferences: { ...preferences, reviewedAt: preferences.reviewedAt?.toISOString() ?? null },
    usage: usageDto(access), canSave: process.env.TODAY_MEAL_PLAN_WRITES_ENABLED === "true",
  };
}

async function eligibleFoods(ownerId, reviewedAt, session = null) {
  const preferences = await getOwnMealPlanPreferences(ownerId, session);
  if (reviewedAt && preferences.reviewedAt?.toISOString() !== reviewedAt) {
    throw problem(409, "MEAL_PREFERENCES_CHANGED");
  }
  const catalog = await Food.find().select("label protein carb fat calories allergenProfile").sort({ label: 1, _id: 1 })
    .session(session).lean();
  if (!preferences.reviewedAt || !validateMealPlanPreferences(preferences, catalog).valid ||
      analyzeOtherAllergenText(preferences.otherAllergenText, catalog).hasUnmapped) {
    throw problem(422, "MEAL_PREFERENCES_REQUIRED");
  }
  return filterFoodsForMealPlan(catalog, preferences);
}

export async function builderFoods(ownerId, query) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const term = query.search?.trim().toLocaleLowerCase("vi");
  const foods = await eligibleFoods(ownerId);
  const matches = term ? foods.filter(food => food.label.toLocaleLowerCase("vi").includes(term)) : foods;
  const items = matches.slice((page - 1) * limit, page * limit).map(({ _id, label, protein, carb, fat, calories }) => ({
    id: String(_id), label, nutrients: { protein, carb, fat, calories },
  }));
  return { page, limit, total: matches.length, items };
}

export async function suggestMeals(actor, input) {
  const { reviewedAt, target, foodIds, mealCount, remaining } = input;
  const before = usageDto(await mealPlanUsage(actor));
  if (before.remaining === 0) throw problem(403, "MEAL_PLAN_LIMIT");
  if (remaining !== before.remaining) throw problem(409, "MEAL_PREFERENCES_CHANGED");
  const foods = await eligibleFoods(actor.id, reviewedAt);
  const allowed = foodIds ? new Set(foodIds) : null;
  const selected = allowed ? foods.filter(item => allowed.has(String(item._id))) : foods;
  if (!hasMealPlanFoodCoverage(selected)) throw problem(422, "MEAL_FOOD_COVERAGE");
  const prices = await getFoodMarketPriceMap(selected.map(item => item._id));
  const foodDatabase = enrichFoodDatabase(selected.map(item => ({
    ...item, _id: String(item._id), marketPrice: prices.get(String(item._id)),
  })));
  const generated = generateMealPlan({
    target, selectedPlan: mealCount, foodDatabase, customFoods: foodIds ? { protein: foodIds } : null,
  });
  const meals = generated.meals.map(({ key, mealName, mealType, proteinFood, carbFood, fatFood }) => ({
    key, name: mealName, type: mealType,
    foods: [proteinFood, carbFood, fatFood].filter(Boolean).map(food => ({ foodId: food._id, amountGrams: food.amount })),
  }));
  if (meals.some(meal => meal.foods.length !== 3)) throw problem(422, "MEAL_FOOD_COVERAGE");
  const normalized = normalizeSavedMealPlanInput({ title: "Gợi ý", target, meals });
  const snapshot = await buildCanonicalSavedMealPlan({ normalized });
  // Chỉ trừ lượt khi đã dựng và kiểm được toàn bộ dữ liệu gửi về app.
  const draft = mealSuggestionResponse.shape.data.parse({
    usage: before, totals: snapshot.totals,
    meals: snapshot.meals.map(meal => ({
      ...meal, foods: meal.foods.map(food => ({ ...food, foodId: String(food.foodId) })),
    })),
  });
  const access = await mealPlanUsage(actor, { spend: true, remaining, reviewedAt });
  if (access.denied) {
    if (usageDto(access).remaining === 0) throw problem(403, "MEAL_PLAN_LIMIT");
    throw problem(409, "MEAL_PREFERENCES_CHANGED");
  }
  return { ...draft, usage: usageDto(access) };
}

const allowedFoods = (ownerId, reviewedAt) => async (meals, session) => {
  const eligible = await eligibleFoods(ownerId, reviewedAt, session);
  const ids = new Set(eligible.map(food => String(food._id)));
  if (meals.some(meal => meal.foods.some(food => !ids.has(food.foodId)))) {
    throw problem(422, "MEAL_FOOD_EXCLUDED");
  }
};

export async function saveCustomerPlan(actor, { reviewedAt, ...input }) {
  return createSavedMealPlan({
    actor, input: { ...input, requestId: input.requestId.toLowerCase() }, validateFoods: allowedFoods(actor.id, reviewedAt),
  });
}

// Mỗi lần sửa tạo một bản ghi mới, nên mã app đang xem đã chỉ đúng một phiên bản. Bản đó hết hiệu lực thì dịch vụ trả 409.
const planCommand = run => async (actor, planId, { reviewedAt, ...input }) => {
  const { title, version } = await findOwnedSavedMealPlan({ ownerId: actor.id, planId });
  return run({
    actor, planId, input: { title, ...input, requestId: input.requestId.toLowerCase(), expectedVersion: version },
    ...(reviewedAt && { validateFoods: allowedFoods(actor.id, reviewedAt) }),
  });
};
export const renameCustomerPlan = planCommand(renameSavedMealPlan);
export const reviseCustomerPlan = planCommand(reviseSavedMealPlan);
export const archiveCustomerPlan = planCommand(archiveSavedMealPlan);
