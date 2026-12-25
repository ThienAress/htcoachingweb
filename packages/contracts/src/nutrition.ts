import { z } from "zod";
import { successEnvelope } from "./common.js";
import { mealNutrients, plan, recipeSummary } from "./meals.js";

const id = z.string().regex(/^[a-f0-9]{24}$/);
const allergyStatus = z.enum(["none_known", "declared", "unsure"]);
const allergen = z.enum([
  "milk", "egg", "fish", "crustacean_shellfish", "tree_nut", "peanut", "wheat", "soy", "sesame",
]);
const preferences = z.strictObject({
  allergyStatus, allergens: z.array(allergen).max(9),
  otherAllergenText: z.string().max(120),
  budgetVndPerDay: z.int().min(30000).max(2000000).nullable(),
});
export const mealPreferencesRequest = preferences.refine(value =>
  new Set(value.allergens).size === value.allergens.length &&
  (value.allergyStatus === "declared") === Boolean(value.allergens.length || value.otherAllergenText.trim()));
const review = z.iso.datetime();
const usage = z.strictObject({
  serviceKey: z.literal("meal_plan"), tier: z.string(), limit: z.int().nonnegative().nullable(),
  remaining: z.int().nonnegative().nullable(), resetAt: z.null(),
});
export const mealSettingsResponse = successEnvelope(z.strictObject({
  preferences: preferences.extend({ allergyStatus: allergyStatus.nullable(), reviewedAt: review.nullable() }),
  usage, canSave: z.boolean(),
}));

const mealType = z.enum(["breakfast", "lunch", "dinner", "snack", "other"]);
const target = z.strictObject({
  protein: z.number().min(0).max(1000), carb: z.number().min(0).max(2000),
  fat: z.number().min(0).max(1000), calories: z.number().positive().max(20000),
});
const food = z.strictObject({ foodId: id, amountGrams: z.number().min(1).max(1000) });
const meal = z.strictObject({
  key: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/i), name: z.string().max(80).regex(/\S/), type: mealType,
  foods: z.array(food).min(1).max(8).refine(items => new Set(items.map(item => item.foodId)).size === items.length),
});
export const mealSuggestionRequest = z.strictObject({
  mealCount: z.int().min(3).max(6), target, reviewedAt: review, remaining: usage.shape.remaining,
  foodIds: z.array(id).min(3).max(100).optional(),
}).refine(value => value.target.protein + value.target.carb + value.target.fat > 0);
export const mealSuggestionResponse = successEnvelope(z.strictObject({
  usage, totals: mealNutrients, meals: z.array(plan.shape.meals.element.extend({ type: mealType })).min(3).max(6),
}));
export const savedPlanParams = z.strictObject({ id });
const savedPlan = z.strictObject({
  requestId: z.uuidv4(), title: z.string().max(30).regex(/\S/), reviewedAt: review,
  target: target.nullable(), meals: z.array(meal).min(1).max(6),
});
const wholeDay = ({ meals }: Pick<z.infer<typeof savedPlan>, "meals">) =>
  new Set(meals.map(item => item.key)).size === meals.length && meals.reduce((sum, item) => sum + item.foods.length, 0) <= 30;
export const savedPlanRequest = savedPlan.refine(wholeDay);
export const savedPlanRenameRequest = savedPlan.pick({ requestId: true, title: true });
export const savedPlanReviseRequest = savedPlan.omit({ title: true }).refine(wholeDay);
export const savedPlanArchiveRequest = savedPlan.pick({ requestId: true });
export const savedPlanArchiveResponse = successEnvelope(z.strictObject({ id }));
export const savedPlanResponse = successEnvelope(plan.extend({
  target: z.strictObject({
    calories: z.number().nullable(), protein: z.number().nullable(),
    fat: z.number().nullable(), carb: z.number().nullable(),
  }).nullable(),
}));

export const recipeParams = recipeSummary.pick({ slug: true });
export const recipeDetailQuery = z.strictObject({ view: z.literal("member").optional() });
export const recipeSourceUrl = z.string().max(2048).regex(/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s\\]*$/i);
export const recipeFiltersResponse = successEnvelope(z.strictObject({
  categories: z.array(z.string()), areas: z.array(z.string()),
}));
export const recipeDetailResponse = successEnvelope(recipeSummary.extend({
  id, name: z.string(), nameEn: z.string(), tags: z.array(z.string()),
  saved: z.boolean().optional(), sourceUrl: recipeSourceUrl.nullable().optional(),
  ingredients: z.array(z.strictObject({ name: z.string(), measure: z.string() })),
  instructions: z.array(z.string()),
  nutrition: mealNutrients.extend({
    sugars: z.number().nonnegative(), salt: z.number().nonnegative(),
    additional: z.array(z.strictObject({
      label: z.string(), unit: z.enum(["kcal", "g", "mcg"]), value: z.number().nonnegative(),
    })).max(60),
  }).nullable(),
}));
export type MealSettings = z.infer<typeof mealSettingsResponse>["data"];
export type MealPreferences = z.infer<typeof mealPreferencesRequest>;
export type MealSuggestion = z.infer<typeof mealSuggestionResponse>["data"];
export type MealSuggestionRequest = z.infer<typeof mealSuggestionRequest>;
export type SavedPlanRequest = z.infer<typeof savedPlanRequest>;
export type SavedPlanRenameRequest = z.infer<typeof savedPlanRenameRequest>;
export type SavedPlanReviseRequest = z.infer<typeof savedPlanReviseRequest>;
export type SavedPlanArchiveRequest = z.infer<typeof savedPlanArchiveRequest>;
export type SavedPlan = z.infer<typeof savedPlanResponse>["data"];
export type RecipeDetail = z.infer<typeof recipeDetailResponse>["data"];
