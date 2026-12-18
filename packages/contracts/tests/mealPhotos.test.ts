import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { mealPhotoKey, mealPhotoParams, mealPhotoResponse, mealPhotoUrlResponse } from "../src/index.js";

it("chỉ nhận mã ảnh, mã tải lại và liên kết có hạn", () => {
  const data = { photoId: "123456789abcdef012345678" };
  expect(mealPhotoKey.safeParse(randomUUID()).success).toBe(true);
  expect(mealPhotoKey.safeParse("lặp").success).toBe(false);
  expect(mealPhotoParams.safeParse(data).success).toBe(true);
  expect(mealPhotoResponse.safeParse({ success: true, data }).success).toBe(true);
  expect(mealPhotoResponse.safeParse({ success: true, data: { ...data, storageKey: "x" } }).success).toBe(false);
  const url = { url: "https://media.invalid/p", expiresInSeconds: 300 };
  expect(mealPhotoUrlResponse.safeParse({ success: true, data: url }).success).toBe(true);
  expect(mealPhotoUrlResponse.safeParse({ success: true, data: { ...url, expiresInSeconds: 301 } }).success).toBe(false);
});
