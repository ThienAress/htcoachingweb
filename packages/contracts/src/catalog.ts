import { z } from "zod";
import { successEnvelope } from "./common.js";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const rating = z.int().min(1).max(5);
export const exerciseReviewParams = z.strictObject({ exerciseId: id });
export const recipeReviewParams = z.strictObject({ recipeId: id });
export const recipeBookmarkParams = z.strictObject({ id });
export const recipeBookmarkResponse = successEnvelope(z.strictObject({ saved: z.boolean() }));

export const catalogReviewRequest = z.strictObject({
  rating, comment: z.string().max(1000).optional(),
});
const review = z.strictObject({
  id, rating, comment: z.string().max(1000), displayName: z.string().min(1).max(80),
  isOwner: z.boolean(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
});
export const catalogReviewsResponse = successEnvelope(z.strictObject({
  items: z.array(review).max(50),
  myReview: review.nullable(),
  page: z.int().positive(),
  limit: z.int().min(1).max(50),
  total: z.int().nonnegative(),
  averageRating: z.number().min(0).max(5),
}));
export const catalogReviewResponse = successEnvelope(review);
export const catalogReviewRemovalResponse = successEnvelope(z.strictObject({ removed: z.literal(true) }));
export const exerciseSuggestionRequest = z.strictObject({
  name: z.string().trim().min(2).max(160),
});
export const exerciseSuggestionResponse = successEnvelope(z.strictObject({ received: z.literal(true) }));

export type CatalogReviewRequest = z.infer<typeof catalogReviewRequest>;
export type CatalogReview = z.infer<typeof review>;
