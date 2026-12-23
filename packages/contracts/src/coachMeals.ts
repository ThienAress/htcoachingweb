import { z } from "zod";
import { successEnvelope } from "./common.js";
import { commentCreateRequest } from "./comments.js";
import { mealPhotoParams } from "./mealPhotos.js";
import { mealDay, mealPageQuery } from "./meals.js";

const id = commentCreateRequest.shape.targetId;
const dateKey = mealDay.shape.dateKey;
const totals = mealDay.shape.dailyTotals;
export const coachMealParams = z.strictObject({ journalId: id });
export const coachMealPhotoParams = coachMealParams.extend(mealPhotoParams.shape);
export const coachMealQuery = mealPageQuery.extend({
  clientId: id.optional(), dateKey: dateKey.optional(), unread: z.literal("1").optional(),
});
export const coachMealCommentRequest = commentCreateRequest.pick({ requestId: true, body: true });

const summary = z.strictObject({
  id, clientId: id, clientName: z.string(), dateKey, submittedAt: z.iso.datetime(),
  meals: z.array(z.string()).min(1).max(10),
  // Không có thông báo dành cho người xem khác với thông báo chưa đọc.
  isRead: z.boolean().nullable(),
});
// Đường dẫn ảnh hết hạn sau 5 phút, giống đường dẫn lấy riêng từng ảnh.
const feedPhoto = z.strictObject({ id: mealPhotoParams.shape.photoId, name: z.string(), url: z.url({ protocol: /^https$/ }) });
const feedItem = summary.extend({ photos: z.array(feedPhoto).max(3), dailyTotals: totals });
const food = z.strictObject({ label: z.string(), amountGrams: z.number().positive(), nutrition: totals });
const entry = z.strictObject({
  name: z.string(), description: z.string(), foods: z.array(food).max(8),
  photoId: mealPhotoParams.shape.photoId.optional(),
  recordedAt: z.iso.datetime().nullable(), calories: z.number().nonnegative().nullable(),
});

export const coachMealFeedResponse = successEnvelope(z.strictObject({
  items: z.array(feedItem).max(50), total: z.int().nonnegative(), unread: z.int().nonnegative(),
  page: z.int().positive(), limit: z.int().min(1).max(50),
}));
export const coachMealResponse = successEnvelope(summary.extend({
  entries: z.array(entry).min(1).max(10), dailyTotals: totals, target: totals.nullable(), canReadComments: z.boolean(),
}));
export const coachMealReadResponse = successEnvelope(z.strictObject({ isRead: z.literal(true) }));

export type CoachMealSummary = z.infer<typeof feedItem>;
export type CoachMeal = z.infer<typeof coachMealResponse>["data"];
export type CoachMealCommentRequest = z.infer<typeof coachMealCommentRequest>;
