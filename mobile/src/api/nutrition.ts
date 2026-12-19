import {
  foodCatalogQuery, mealFoodsResponse, mealPreferencesRequest, mealRecipesResponse, mealSettingsResponse,
  mealSuggestionRequest, mealSuggestionResponse, recipeCatalogQuery, recipeDetailResponse, recipeFiltersResponse,
  recipeParams, savedPlanParams, savedPlanRequest, savedPlanResponse,
  type MealPreferences, type MealSuggestionRequest, type SavedPlanRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export type RecipeFilters = { area?: string; category?: string; search?: string };

export function createNutritionApi(request: Client) {
  const preferences = "/meal-plan-preferences/me";
  return {
    settings: () => request(preferences, mealSettingsResponse),
    update: (body: MealPreferences) => request(preferences, mealSettingsResponse, {
      method: "PUT", body: check(mealPreferencesRequest.safeParse(body)),
    }),
    clear: () => request(preferences, mealSettingsResponse, { method: "DELETE" }),
    async plan(id: string) {
      check(savedPlanParams.safeParse({ id }));
      return request("/saved-meal-plans/" + id, savedPlanResponse);
    },
    save: (body: SavedPlanRequest) => request("/saved-meal-plans", savedPlanResponse, {
      method: "POST", body: check(savedPlanRequest.safeParse(body)),
    }),
    suggest: (body: MealSuggestionRequest) => request("/meal-plan-suggestions", mealSuggestionResponse, {
      method: "POST", body: check(mealSuggestionRequest.safeParse(body)),
    }),
    async foods(search: string, page: number) {
      const query = { search, page: String(page), limit: "10", view: "builder" };
      check(foodCatalogQuery.safeParse(query));
      return request("/foods?" + new URLSearchParams(query), mealFoodsResponse);
    },
    filters: () => request("/recipes/filters", recipeFiltersResponse),
    async recipes(filters: RecipeFilters, page: number) {
      const query = { ...filters, page: String(page), limit: "20", view: "catalog" };
      check(recipeCatalogQuery.safeParse(query));
      return request("/recipes?" + new URLSearchParams(query), mealRecipesResponse);
    },
    async recipe(slug: string) {
      check(recipeParams.safeParse({ slug }));
      return request("/recipes/" + slug, recipeDetailResponse);
    },
  };
}
