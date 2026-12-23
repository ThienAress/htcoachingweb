import {
  coachMealCommentRequest, coachMealFeedResponse, coachMealParams, coachMealPhotoParams, coachMealQuery,
  coachMealReadResponse, coachMealResponse, commentResponse, commentThreadResponse, mealPageQuery, mealPhotoUrlResponse,
  type CoachMealCommentRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/coach-meals";
function report(journalId: string) {
  check(coachMealParams.safeParse({ journalId }));
  return root + "/" + journalId;
}

export type MealFilters = { dateKey?: string; clientId?: string; unread?: boolean };

export function createCoachMealsApi(request: Client) {
  return {
    async feed(page: number, filters: MealFilters) {
      const query = {
        page: String(page), limit: "20", ...(filters.dateKey && { dateKey: filters.dateKey }),
        ...(filters.clientId && { clientId: filters.clientId }), ...(filters.unread && { unread: "1" }),
      };
      check(coachMealQuery.safeParse(query));
      return request(root + "?" + new URLSearchParams(query), coachMealFeedResponse);
    },
    async detail(journalId: string) {
      return request(report(journalId), coachMealResponse);
    },
    async link(journalId: string, photoId: string) {
      check(coachMealPhotoParams.safeParse({ journalId, photoId }));
      return request(report(journalId) + "/photos/" + photoId + "/url", mealPhotoUrlResponse);
    },
    async markRead(journalId: string) {
      return request(report(journalId) + "/read", coachMealReadResponse, { method: "POST" });
    },
    async comments(journalId: string, page: number) {
      const query = { page: String(page), limit: "20" };
      check(mealPageQuery.safeParse(query));
      return request(report(journalId) + "/comments?" + new URLSearchParams(query), commentThreadResponse);
    },
    async comment(journalId: string, input: CoachMealCommentRequest) {
      return request(report(journalId) + "/comments", commentResponse, {
        method: "POST", body: check(coachMealCommentRequest.safeParse(input)),
      });
    },
  };
}
