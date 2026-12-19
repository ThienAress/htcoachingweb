import { z } from "zod";
import { successEnvelope } from "./common.js";
import { todayParams } from "./today.js";

const id = z.string().regex(/^[a-fA-F0-9]{24}$/);
const amount = z.number().min(1).max(1000);
const grams = z.strictObject({ foodId: id, amountGrams: amount });
const nutrient = z.number().nonnegative();
export const mealNutrients = z.strictObject({ protein: nutrient, carb: nutrient, fat: nutrient, calories: nutrient });
const totals = mealNutrients;
const status = z.enum(["eaten", "changed", "skipped"]);
const entryId = z.string().regex(/^[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i);
const text = (max: number) => z.string().max(max).regex(/\S/);
const common = {
  note: z.string().max(240).optional(),
  photoId: id.nullable().optional(),
  // Có thể nhận số hiển thị từ ứng dụng, máy chủ luôn tính lại từ thực đơn.
  actualTotals: totals.partial().optional(),
};

export const mealParams = todayParams.extend({ entryId });
export const mealRequest = z.discriminatedUnion("mode", [
  z.strictObject({
    ...common, mode: z.literal("follow_plan"), status, plannedMealKey: text(40),
    adjustments: z.array(grams).min(1).max(8)
      .refine(items => new Set(items.map(item => item.foodId.toLowerCase())).size === items.length).optional(),
  }),
  z.strictObject({ ...common, mode: z.literal("recipe"), status: z.literal("eaten"), recipeId: id }),
  z.strictObject({
    ...common, mode: z.literal("manual"), status: z.literal("eaten"),
    mealName: text(80).optional(), description: text(240),
  }),
]);

export const nutritionSubmitRequest = z.strictObject({
  requestId: z.uuidv4(), expectedRevision: z.int().min(0),
});
export const mealAssignmentRequest = nutritionSubmitRequest.extend({ savedMealPlanId: id.nullable() });
export const mealPageQuery = z.strictObject({
  page: z.string().regex(/^[1-9]\d{0,6}$/).optional(),
  limit: z.string().regex(/^(?:[1-9]|[1-4]\d|50)$/).optional(),
});
export const mealSearchQuery = mealPageQuery.extend({ search: z.string().max(100).optional() });

const planName = z.strictObject({ id, title: z.string() });
const mealFood = grams.extend({ label: z.string(), nutrition: totals });
const plannedMeal = z.strictObject({
  key: z.string(), name: z.string(), foods: z.array(mealFood).max(8), totals,
});
export const plan = planName.extend({ meals: z.array(plannedMeal), totals });
const entry = z.strictObject({
  entryId, mode: z.enum(["manual", "follow_plan", "recipe"]), status,
  label: z.string(), note: z.string(), mealName: z.string(), description: z.string(),
  plannedMealKey: z.string(), recipeId: id.nullable(), editCount: z.int().min(0).max(1),
  actualFoods: z.array(mealFood).max(8), actualTotals: totals.nullable(),
  photoId: id.optional(), recordedAt: z.iso.datetime().nullable(),
});
export const mealDay = z.strictObject({
  dateKey: todayParams.shape.dateKey, journalId: id.nullable(), revision: z.int().nonnegative(),
  accessMode: z.enum(["coaching", "self_managed"]), canEdit: z.boolean(),
  assignment: plan.nullable(), entries: z.array(entry).max(10),
  dailyTotals: totals, submittedAt: z.iso.datetime().nullable(),
});

const list = <T extends z.ZodType>(item: T) => successEnvelope(z.strictObject({
  items: z.array(item).max(50), total: z.int().nonnegative(), page: z.int().positive(), limit: z.int().min(1).max(50),
}));
export const mealDayResponse = successEnvelope(mealDay);
export const mealPlanListResponse = list(planName);
// Chỉ thêm thông tin khi app yêu cầu rõ chế độ danh mục. Bộ chọn cũ đọc DTO ngắn.
export const foodCatalogQuery = mealSearchQuery.extend({ view: z.literal("builder").optional() });
export const recipeCatalogQuery = mealSearchQuery.extend({
  view: z.literal("catalog").optional(), area: text(100).optional(), category: text(100).optional(),
});
export const recipeSummary = z.strictObject({
  slug: z.string().max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.string(), area: z.string(), prepTime: z.string(),
  thumbnail: z.string().max(2048).regex(/^https:\/\/(?:res\.cloudinary\.com|(?:www\.)?themealdb\.com|htcoachingweb\.io\.vn)\//i).nullable(),
});
export const mealFoodsResponse = list(z.strictObject({ id, label: z.string(), nutrients: totals.optional() }));
export const mealRecipesResponse = list(z.strictObject({ id, name: z.string(), details: recipeSummary.optional() }));
export type CatalogFoodItem = z.infer<typeof mealFoodsResponse>["data"]["items"][number];
export type CatalogRecipeItem = z.infer<typeof mealRecipesResponse>["data"]["items"][number];

export type MealRequest = z.infer<typeof mealRequest>;
export type MealDay = z.infer<typeof mealDay>;
export type MealEntry = z.infer<typeof entry>;
export type PlannedMeal = z.infer<typeof plannedMeal>;
export type MealTotals = z.infer<typeof totals>;
export type MealAssignmentRequest = z.infer<typeof mealAssignmentRequest>;
export type NutritionSubmitRequest = z.infer<typeof nutritionSubmitRequest>;
