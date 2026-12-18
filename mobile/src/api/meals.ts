import {
  commentCreateRequest, commentEditRequest, commentParams, commentRemoveRequest, commentResponse,
  commentTargetParams, commentThreadResponse, mealAssignmentRequest, mealDayResponse, mealFoodsResponse,
  mealPageQuery, mealParams, mealPhotoKey, mealPhotoParams, mealPhotoResponse, mealPhotoUrlResponse,
  mealPlanListResponse, mealRecipesResponse, mealRequest, mealSearchQuery, nutritionSubmitRequest,
  pushDeviceRequest, pushDeviceResponse, todayParams,
  type CommentCreateRequest, type CommentEditRequest, type CommentRemoveRequest, type CommentTarget,
  type MealAssignmentRequest, type MealRequest, type NutritionSubmitRequest, type PushDeviceRequest,
} from "@htcoaching/contracts";
import { ApiError, type Client } from "./client";

function check<T>(input: { success: true; data: T } | { success: false }) {
  if (!input.success) throw new ApiError("Vui lòng kiểm tra lại thông tin đã nhập.", 400);
  return input.data;
}

function journal(dateKey: string) {
  check(todayParams.safeParse({ dateKey }));
  return "/daily-journals/" + dateKey;
}

function query(page: number, search?: string) {
  const params = { page: String(page), limit: "20", ...(search ? { search } : {}) };
  check((search === undefined ? mealPageQuery : mealSearchQuery).safeParse(params));
  return "?" + new URLSearchParams(params).toString();
}

export function createMealsApi(request: Client) {
  const commentsPath = "/coaching-comments";
  const current = "/push-devices/current";
  return {
    async day(dateKey: string) {
      return request(journal(dateKey) + "/nutrition", mealDayResponse);
    },
    async save(dateKey: string, entryId: string, body: MealRequest) {
      check(mealParams.safeParse({ dateKey, entryId }));
      return request(journal(dateKey) + "/meals/" + entryId, mealDayResponse, {
        method: "PUT", body: check(mealRequest.safeParse(body)),
      });
    },
    async assign(dateKey: string, body: MealAssignmentRequest) {
      return request(journal(dateKey) + "/nutrition/assignment", mealDayResponse, {
        method: "PUT", body: check(mealAssignmentRequest.safeParse(body)),
      });
    },
    async submit(dateKey: string, body: NutritionSubmitRequest) {
      return request(journal(dateKey) + "/nutrition/submit", mealDayResponse, {
        method: "POST", body: check(nutritionSubmitRequest.safeParse(body)),
      });
    },
    async plans(page = 1) {
      return request("/saved-meal-plans" + query(page), mealPlanListResponse);
    },
    async foods(search: string, page = 1) {
      return request("/foods" + query(page, search), mealFoodsResponse);
    },
    async recipes(search: string, page = 1) {
      return request("/recipes" + query(page, search), mealRecipesResponse);
    },
    async comments(target: CommentTarget, page = 1) {
      const { targetType, targetId } = check(commentTargetParams.safeParse(target));
      return request([commentsPath, targetType, targetId].join("/") + query(page), commentThreadResponse);
    },
    async comment(input: CommentCreateRequest) {
      return request(commentsPath, commentResponse, {
        method: "POST", body: check(commentCreateRequest.safeParse(input)),
      });
    },
    async editComment(commentId: string, input: CommentEditRequest) {
      check(commentParams.safeParse({ commentId }));
      return request(commentsPath + "/" + commentId, commentResponse, {
        method: "PATCH", body: check(commentEditRequest.safeParse(input)),
      });
    },
    async removeComment(commentId: string, input: CommentRemoveRequest) {
      check(commentParams.safeParse({ commentId }));
      return request(commentsPath + "/" + commentId, commentResponse, {
        method: "DELETE", body: check(commentRemoveRequest.safeParse(input)),
      });
    },
    async upload(uri: string, clientKey: string) {
      check(mealPhotoKey.safeParse(clientKey));
      if (!uri.startsWith("file://")) throw new ApiError("Vui lòng chọn lại ảnh bữa ăn.", 400);
      return request("/meal-photos", mealPhotoResponse, { method: "POST", photo: { clientKey, uri } });
    },
    async link(photoId: string) {
      check(mealPhotoParams.safeParse({ photoId }));
      return request("/meal-photos/" + photoId + "/url", mealPhotoUrlResponse);
    },
    async register(device: PushDeviceRequest) {
      return request(current, pushDeviceResponse, { method: "PUT", body: check(pushDeviceRequest.safeParse(device)) });
    },
    unregister: () => request(current, pushDeviceResponse, { method: "DELETE" }),
  };
}

export type MealsApi = ReturnType<typeof createMealsApi>;
