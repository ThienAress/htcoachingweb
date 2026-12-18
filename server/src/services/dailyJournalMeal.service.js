import { isDeepStrictEqual } from "node:util";
import { journalError } from "./dailyJournalAccess.service.js";
import { storedEntryCommand } from "./dailyJournalNutrition.service.js";

// Web lưu cả ngày. Một lần đồng bộ từ ứng dụng chỉ được thay đúng một mục.
export const matchesStoredMeal = (existing, incoming, photoId) => {
  if (!existing) return false;
  if (photoId !== undefined && (String(existing.photoId || "") || null) !== photoId) return false;
  const { adjustments = [], ...stored } = storedEntryCommand(existing);
  const { adjustments: requested = [], ...fields } = incoming;
  if (!isDeepStrictEqual(stored, fields)) return false;
  // Các định lượng bỏ trống được giữ như trong actualMealSnapshot.
  return requested.every(({ foodId, amountGrams }) =>
    adjustments.some(item => item.foodId === foodId && item.amountGrams === amountGrams));
};

export const mergeSavedMeal = (entries, item, photoId) => {
  const index = entries.findIndex(entry => entry.entryId === item.entryId);
  if (index < 0 && entries.length >= 10) {
    throw journalError(409, "Mỗi ngày chỉ ghi được tối đa 10 bữa.", "MEAL_LIMIT_REACHED");
  }
  if (photoId) {
    throw journalError(404, "Không tìm thấy ảnh bữa ăn.", "MEAL_PHOTO_NOT_FOUND");
  }
  if (photoId === null) delete item.photoId;
  const result = entries.map(entry => entry.toObject());
  if (index < 0) result.push(item);
  else result[index] = item;
  return result;
};
