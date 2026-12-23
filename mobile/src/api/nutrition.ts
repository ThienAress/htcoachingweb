import {
  foodCatalogQuery, mealFoodsResponse, mealPreferencesRequest, mealRecipesResponse, mealSettingsResponse,
  mealSuggestionRequest, mealSuggestionResponse, recipeCatalogQuery, recipeDetailResponse, recipeFiltersResponse,
  recipeParams, savedPlanArchiveRequest, savedPlanArchiveResponse, savedPlanParams, savedPlanRenameRequest, savedPlanRequest,
  savedPlanResponse, savedPlanReviseRequest,
  recipeBookmarkParams, recipeBookmarkResponse,
  type MealPreferences, type MealSuggestionRequest, type SavedPlanArchiveRequest, type SavedPlanRenameRequest,
  type SavedPlanRequest, type SavedPlanReviseRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export type RecipeFilters = { area?: string; category?: string; search?: string };

export function createNutritionApi(request: Client) {
  const preferences = "/meal-plan-preferences/me";
  const planPath = (id: string) => "/saved-meal-plans/" + check(savedPlanParams.safeParse({ id })).id;
  return {
    settings: () => request(preferences, mealSettingsResponse),
    update: (body: MealPreferences) => request(preferences, mealSettingsResponse, {
      method: "PUT", body: check(mealPreferencesRequest.safeParse(body)),
    }),
    clear: () => request(preferences, mealSettingsResponse, { method: "DELETE" }),
    async plan(id: string) {
      return request(planPath(id), savedPlanResponse);
    },
    async rename(id: string, body: SavedPlanRenameRequest) {
      return request(planPath(id), savedPlanResponse, { method: "PATCH", body: check(savedPlanRenameRequest.safeParse(body)) });
    },
    async revise(id: string, body: SavedPlanReviseRequest) {
      return request(planPath(id) + "/revisions", savedPlanResponse, {
        method: "POST", body: check(savedPlanReviseRequest.safeParse(body)),
      });
    },
    async archive(id: string, body: SavedPlanArchiveRequest) {
      return request(planPath(id) + "/archive", savedPlanArchiveResponse, {
        method: "POST", body: check(savedPlanArchiveRequest.safeParse(body)),
      });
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
    async recipes(filters: RecipeFilters, page: number, saved = false) {
      const query = { ...filters, page: String(page), limit: "20", view: "catalog" };
      check(recipeCatalogQuery.safeParse(query));
      const path = saved ? "/recipe-bookmarks" : "/recipes";
      return request(path + "?" + new URLSearchParams(query), mealRecipesResponse);
    },
    async recipe(slug: string) {
      check(recipeParams.safeParse({ slug }));
      return request("/recipes/" + slug + "?view=member", recipeDetailResponse);
    },
    async bookmark(id: string, saved: boolean) {
      check(recipeBookmarkParams.safeParse({ id }));
      return request("/recipe-bookmarks/" + id, recipeBookmarkResponse, { method: saved ? "PUT" : "DELETE" });
    },
  };
}
