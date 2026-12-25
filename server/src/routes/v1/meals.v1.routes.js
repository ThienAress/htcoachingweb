import {
  commentCreateRequest, commentEditRequest, commentParams, commentRemoveRequest, commentTargetParams,
  mealAssignmentRequest, mealPageQuery, mealParams, mealRequest, foodCatalogQuery, recipeCatalogQuery, nutritionSubmitRequest, todayParams,
} from "@htcoaching/contracts";
import {
  assignPlan, getMealDay, listFoods, listPlans, listRecipes, saveMeal, submitNutrition,
} from "../../controllers/v1/meals.v1.controller.js";
import { addComment, editComment, listComments, removeComment } from "../../controllers/v1/comments.v1.controller.js";
import { coachingCommentMutationLimiter, dailyJournalMutationLimiter } from "../../middlewares/rateLimit.js";
import { defineRoute } from "./defineRoute.js";
import { platformInput } from "./validate.js";

const input = schemas => platformInput({
  ...schemas,
  paramsError: { success: false, code: "VALIDATION_FAILED", message: "Ngày hoặc mục đã chọn chưa hợp lệ." },
});

export const registerMealRoutes = router => {
  defineRoute(router, {
    method: "get", path: "/daily-journals/:dateKey/nutrition", auth: "bearer",
    operation: "daily_journal.read",
    validate: input({ params: todayParams }), handler: getMealDay,
  });
  defineRoute(router, {
    method: "put", path: "/daily-journals/:dateKey/meals/:entryId", auth: "bearer",
    operation: "daily_journal.save", limiter: dailyJournalMutationLimiter,
    validate: input({ body: mealRequest, params: mealParams }), handler: saveMeal,
  });
  defineRoute(router, {
    method: "put", path: "/daily-journals/:dateKey/nutrition/assignment", auth: "bearer",
    operation: "daily_journal.assign", limiter: dailyJournalMutationLimiter,
    validate: input({ body: mealAssignmentRequest, params: todayParams }), handler: assignPlan,
  });
  defineRoute(router, {
    method: "post", path: "/daily-journals/:dateKey/nutrition/submit", auth: "bearer",
    operation: "daily_journal.nutrition_submit", limiter: dailyJournalMutationLimiter,
    validate: input({ body: nutritionSubmitRequest, params: todayParams }), handler: submitNutrition,
  });
  defineRoute(router, {
    method: "get", path: "/saved-meal-plans", auth: "bearer",
    operation: "saved_meal_plan.list",
    validate: input({ query: mealPageQuery }), handler: listPlans,
  });
  defineRoute(router, {
    method: "get", path: "/foods", auth: "bearer",
    operation: "food.list",
    validate: input({ query: foodCatalogQuery }), handler: listFoods,
  });
  defineRoute(router, {
    method: "get", path: "/recipes", auth: "bearer",
    operation: "recipe.public.list",
    validate: input({ query: recipeCatalogQuery }), handler: listRecipes,
  });
  defineRoute(router, {
    method: "get", path: "/coaching-comments/:targetType/:targetId", auth: "bearer",
    operation: "coaching_comment.list",
    validate: input({ params: commentTargetParams, query: mealPageQuery }), handler: listComments,
  });
  defineRoute(router, {
    method: "post", path: "/coaching-comments", auth: "bearer",
    operation: "coaching_comment.create", limiter: coachingCommentMutationLimiter,
    validate: input({ body: commentCreateRequest }), handler: addComment,
  });
  defineRoute(router, {
    method: "patch", path: "/coaching-comments/:commentId", auth: "bearer",
    operation: "coaching_comment.edit", limiter: coachingCommentMutationLimiter,
    validate: input({ body: commentEditRequest, params: commentParams }), handler: editComment,
  });
  defineRoute(router, {
    method: "delete", path: "/coaching-comments/:commentId", auth: "bearer",
    operation: "coaching_comment.remove", limiter: coachingCommentMutationLimiter,
    validate: input({ body: commentRemoveRequest, params: commentParams }), handler: removeComment,
  });
};
