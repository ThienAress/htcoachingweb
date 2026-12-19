import {
  catalogReviewRemovalResponse, catalogReviewResponse, catalogReviewsResponse,
} from "@htcoaching/contracts";
import {
  deleteExerciseReview, findPublicExercise, findReviewableExercise, getExerciseReviews, upsertExerciseReview,
} from "../../services/exerciseReview.service.js";
import {
  deleteRecipeReview, findPublishedRecipe, getRecipeReviews, upsertRecipeReview,
} from "../../services/recipeReview.service.js";
import { respond } from "./respond.js";

function reviewDto({ id, rating, comment, createdAt, updatedAt, displayName, isOwner }) {
  const hasContact = displayName.includes("@") || displayName.replace(/\D/g, "").length >= 8;
  return {
    id: String(id), rating, comment: comment ?? "", isOwner,
    displayName: hasContact ? "Thành viên HTCOACHING" : displayName,
    createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(),
  };
}

function reviewsFor({ key, find, canWrite, list, save, remove, unavailable }) {
  async function requireItem(id, lookup) {
    if (!await lookup(id)) throw Object.assign(new Error(), { status: 404, code: unavailable });
  }

  return {
    list: respond(catalogReviewsResponse, async req => {
      const id = req.params[key];
      await requireItem(id, find);
      const page = Number(req.query.page ?? 1);
      const limit = Number(req.query.limit ?? 10);
      const { items, summary, myReview } = await list(id, req.user.id, { page, limit });
      return {
        page, limit, total: summary.total, averageRating: summary.averageRating,
        items: items.map(reviewDto), myReview: myReview ? reviewDto(myReview) : null,
      };
    }),
    save: respond(catalogReviewResponse, async req => {
      const id = req.params[key];
      await requireItem(id, canWrite);
      const { rating, comment } = req.body;
      try {
        return reviewDto(await save({ [key]: id, userId: req.user.id, rating, comment }));
      } catch (error) {
        if (error.statusCode === 400) error.code = "CATALOG_REVIEW_REJECTED";
        throw error;
      }
    }),
    remove: respond(catalogReviewRemovalResponse, async req => {
      const removed = await remove(req.params[key], req.user.id);
      if (!removed) throw Object.assign(new Error(), { status: 404, code: "CATALOG_REVIEW_NOT_FOUND" });
      return { removed };
    }),
  };
}

export const exerciseReviews = reviewsFor({
  key: "exerciseId", find: findPublicExercise, canWrite: findReviewableExercise,
  list: getExerciseReviews, save: upsertExerciseReview, remove: deleteExerciseReview,
  unavailable: "EXERCISE_NOT_FOUND",
});

export const recipeReviews = reviewsFor({
  key: "recipeId", find: findPublishedRecipe, canWrite: findPublishedRecipe,
  list: getRecipeReviews, save: upsertRecipeReview, remove: deleteRecipeReview,
  unavailable: "RECIPE_NOT_AVAILABLE",
});
