import {
  mealPreferencesRequest, mealSuggestionRequest, recipeParams, savedPlanArchiveRequest, savedPlanParams, savedPlanRenameRequest,
  savedPlanRequest, savedPlanReviseRequest,
  catalogReviewRequest, mealPageQuery, recipeBookmarkParams, recipeCatalogQuery, recipeDetailQuery, recipeReviewParams,
} from "@htcoaching/contracts";
import {
  archivePlan, bookmarks, changeBookmark, settings, setPreferences, clearPreferences, suggest, savePlan, planDetail, recipeFilters,
  recipeDetail, renamePlan, revisePlan,
} from "../../controllers/v1/nutrition.v1.controller.js";
import { recipeReviews } from "../../controllers/v1/catalogReviews.v1.controller.js";
import {
  v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
  recipeReviewMutationLimiter, savedMealPlanMutationLimiter,
} from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const input = options => platformInput({
  ...options, paramsError: { success: false, code: "VALIDATION_FAILED", message: "Vui lòng chọn lại từ danh sách." },
});

export const registerNutritionRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/recipes/:recipeId/reviews", auth: "bearer", operation: "recipe_review.list",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: recipeReviewParams, query: mealPageQuery }), handler: recipeReviews.list,
  });
  defineRoute(router, {
    method: "put", path: "/recipes/:recipeId/reviews/me", auth: "bearer", operation: "recipe_review.save",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, recipeReviewMutationLimiter],
    validate: input({ params: recipeReviewParams, body: catalogReviewRequest }), handler: recipeReviews.save,
  });
  defineRoute(router, {
    method: "delete", path: "/recipes/:recipeId/reviews/me", auth: "bearer", operation: "recipe_review.remove",
    limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, recipeReviewMutationLimiter],
    validate: input({ params: recipeReviewParams }), handler: recipeReviews.remove,
  });
  defineRoute(router, {
    method: "get", path: "/meal-plan-preferences/me", auth: "bearer",
    operation: "meal_plan.settings", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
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
    operation: "saved_meal_plan.detail", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: savedPlanParams }), handler: planDetail,
  });
  defineRoute(router, {
    method: "patch", path: "/saved-meal-plans/:id", auth: "bearer",
    operation: "saved_meal_plan.rename", limiter: savedMealPlanMutationLimiter,
    validate: input({ params: savedPlanParams, body: savedPlanRenameRequest }), handler: renamePlan,
  });
  defineRoute(router, {
    method: "post", path: "/saved-meal-plans/:id/revisions", auth: "bearer",
    operation: "saved_meal_plan.revise", limiter: savedMealPlanMutationLimiter,
    validate: input({ params: savedPlanParams, body: savedPlanReviseRequest }), handler: revisePlan,
  });
  defineRoute(router, {
    method: "post", path: "/saved-meal-plans/:id/archive", auth: "bearer",
    operation: "saved_meal_plan.archive", limiter: savedMealPlanMutationLimiter,
    validate: input({ params: savedPlanParams, body: savedPlanArchiveRequest }), handler: archivePlan,
  });
  defineRoute(router, {
    method: "get", path: "/recipes/filters", auth: "bearer",
    operation: "recipe.public.filters", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({}), handler: recipeFilters,
  });
  defineRoute(router, {
    method: "get", path: "/recipes/:slug", auth: "bearer",
    operation: "recipe.public.detail", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ params: recipeParams, query: recipeDetailQuery }), handler: recipeDetail,
  });
  defineRoute(router, {
    method: "get", path: "/recipe-bookmarks", auth: "bearer",
    operation: "recipe_bookmark.list", limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: input({ query: recipeCatalogQuery }), handler: bookmarks,
  });
  defineRoute(router, {
    method: "put", path: "/recipe-bookmarks/:id", auth: "bearer",
    operation: "recipe_bookmark.save", limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: input({ params: recipeBookmarkParams }), handler: changeBookmark(true),
  });
  defineRoute(router, {
    method: "delete", path: "/recipe-bookmarks/:id", auth: "bearer",
    operation: "recipe_bookmark.remove", limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: input({ params: recipeBookmarkParams }), handler: changeBookmark(false),
  });
};
