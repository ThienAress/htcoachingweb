import {
  mealSettingsResponse, mealSuggestionResponse, recipeDetailResponse, recipeFiltersResponse,
  recipeSummary, savedPlanResponse,
} from "@htcoaching/contracts";
import { mealSettings, saveCustomerPlan, suggestMeals } from "../../services/customerNutrition.service.js";
import { getOwnedSavedMealPlan } from "../../services/savedMealPlan.service.js";
import { deleteOwnMealPlanPreferences, updateOwnMealPlanPreferences } from "../../services/mealPlanPreference.service.js";
import {
  publishedRecipeBySlug, publishedRecipes, recipeArea, recipeAreas, recipeCategories,
} from "../../services/recipeCatalog.service.js";
import { respond } from "./respond.js";

export const settings = respond(mealSettingsResponse, req => mealSettings(req.user));
export const setPreferences = respond(mealSettingsResponse, async req =>
  mealSettings(req.user, await updateOwnMealPlanPreferences(req.user.id, req.body)));
export const clearPreferences = respond(mealSettingsResponse, async req =>
  mealSettings(req.user, await deleteOwnMealPlanPreferences(req.user.id)));
export const suggest = respond(mealSuggestionResponse, req => suggestMeals(req.user, req.body));

function planDto({ _id, title, target, totals, meals }) {
  return {
    id: String(_id), title, totals,
    target: target ? {
      calories: target.calories ?? null, protein: target.protein ?? null,
      carb: target.carb ?? null, fat: target.fat ?? null,
    } : null,
    meals: meals.map(({ key, name, foods, totals }) => ({ key, name, foods, totals })),
  };
}

export const planDetail = respond(savedPlanResponse, async req =>
  planDto(await getOwnedSavedMealPlan({ ownerId: req.user.id, planId: req.params.id })));
export const savePlan = respond(savedPlanResponse, async (req, res) => {
  const { id, role } = req.user;
  const result = await saveCustomerPlan({ id, role }, req.body);
  if (!result.idempotentReplay) res.status(201);
  return planDto(result.data);
});

function summary(recipe) {
  const thumbnail = recipeSummary.shape.thumbnail.safeParse(recipe.thumbnail);
  return {
    slug: recipe.slug, category: recipe.category || "", area: recipeArea(recipe.area) || "",
    prepTime: recipe.prepTime || "", thumbnail: thumbnail.success ? thumbnail.data : null,
  };
}

export async function recipeCatalog({ search, area, category, page, limit = 20, view }) {
  const { data, pagination } = await publishedRecipes({ search, area, category, page, limit });
  return {
    page: pagination.page, limit: pagination.limit, total: pagination.total,
    items: data.map(item => ({
      id: String(item._id), name: item.name, ...(view === "catalog" ? { details: summary(item) } : {}),
    })),
  };
}

export const recipeFilters = respond(recipeFiltersResponse, async () => {
  const [areas, categories] = await Promise.all([recipeAreas(), recipeCategories()]);
  return { areas, categories };
});

export const recipeDetail = respond(recipeDetailResponse, async req => {
  const recipe = await publishedRecipeBySlug(req.params.slug);
  if (!recipe) throw Object.assign(new Error("Recipe unavailable"), { code: "RECIPE_NOT_AVAILABLE", statusCode: 404 });
  const { nutrition } = recipe;
  return {
    ...summary(recipe), id: String(recipe._id), name: recipe.name, nameEn: recipe.nameEn || "",
    ingredients: (recipe.ingredients ?? []).map(({ name, measure }) => ({ name, measure: measure || "" })),
    instructions: recipe.instructions ?? [], tags: recipe.tags ?? [],
    nutrition: nutrition.status === "available" ? {
      ...nutrition.values,
      additional: nutrition.additional.map(({ label, value, unit }) => ({ label, value, unit })),
    } : null,
  };
});
