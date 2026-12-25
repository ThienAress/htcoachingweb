import {
  catalogReviewRemovalResponse, catalogReviewRequest, catalogReviewResponse, catalogReviewsResponse,
  exerciseReviewParams, mealPageQuery, recipeReviewParams, type CatalogReviewRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export type ReviewTarget = "exercises" | "recipes";

function pathFor(target: ReviewTarget, id: string) {
  if (target === "exercises") check(exerciseReviewParams.safeParse({ exerciseId: id }));
  else check(recipeReviewParams.safeParse({ recipeId: id }));
  return "/" + target + "/" + id + "/reviews";
}

export function createCatalogReviewsApi(request: Client) {
  return {
    async list(target: ReviewTarget, id: string, page: number) {
      const query = { page: String(page), limit: "10" };
      check(mealPageQuery.safeParse(query));
      return request(pathFor(target, id) + "?" + new URLSearchParams(query), catalogReviewsResponse);
    },
    async save(target: ReviewTarget, id: string, input: CatalogReviewRequest) {
      return request(pathFor(target, id) + "/me", catalogReviewResponse, {
        method: "PUT", body: check(catalogReviewRequest.safeParse(input)),
      });
    },
    async remove(target: ReviewTarget, id: string) {
      return request(pathFor(target, id) + "/me", catalogReviewRemovalResponse, { method: "DELETE" });
    },
  };
}
