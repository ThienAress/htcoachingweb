import {
  mealPreferencesRequest, mealSuggestionRequest, recipeParams, savedPlanParams, savedPlanRequest,
} from "@htcoaching/contracts";
import {
  settings, setPreferences, clearPreferences, suggest, savePlan, planDetail, recipeFilters, recipeDetail,
} from "../../controllers/v1/nutrition.v1.controller.js";
import { apiLimiter, savedMealPlanMutationLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const input = options => platformInput({
  ...options, paramsError: { success: false, code: "VALIDATION_FAILED", message: "Vui lòng chọn lại từ danh sách." },
});

export const registerNutritionRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/meal-plan-preferences/me", auth: "bearer",
    operation: "meal_plan.settings", limiter: apiLimiter,
    validate: input({}), handler: settings,
  });
  defineRoute(router, {
    method: "put", path: "/meal-plan-preferences/me", auth: "bearer",
    operation: "meal_plan.preferences", limiter: savedMealPlanMutationLimiter,
    validate: input({ body: mealPreferencesRequest }), handler: setPreferences,
  });
  defineRoute(router, {
    method: "delete", path: "/meal-plan-preferences/me", auth: "bearer",
    operation: "meal_plan.clear_preferences", limiter: savedMealPlanMutationLimiter,
    validate: input({}), handler: clearPreferences,
  });
  defineRoute(router, {
    method: "post", path: "/meal-plan-suggestions", auth: "bearer",
    operation: "meal_plan.suggest", limiter: savedMealPlanMutationLimiter,
    validate: input({ body: mealSuggestionRequest }), handler: suggest,
  });
  defineRoute(router, {
    method: "post", path: "/saved-meal-plans", auth: "bearer",
    operation: "saved_meal_plan.create", limiter: savedMealPlanMutationLimiter,
    validate: input({ body: savedPlanRequest }), handler: savePlan,
  });
  defineRoute(router, {
    method: "get", path: "/saved-meal-plans/:id", auth: "bearer",
    operation: "saved_meal_plan.detail", limiter: apiLimiter,
    validate: input({ params: savedPlanParams }), handler: planDetail,
  });
  defineRoute(router, {
    method: "get", path: "/recipes/filters", auth: "bearer",
    operation: "recipe.public.filters", limiter: apiLimiter,
    validate: input({}), handler: recipeFilters,
  });
  defineRoute(router, {
    method: "get", path: "/recipes/:slug", auth: "bearer",
    operation: "recipe.public.detail", limiter: apiLimiter,
    validate: input({ params: recipeParams }), handler: recipeDetail,
  });
};
