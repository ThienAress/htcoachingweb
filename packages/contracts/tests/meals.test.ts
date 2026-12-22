import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import * as schema from "../src/index.js";

const id = "ab".repeat(12);
const manual = { mode: "manual", status: "eaten", mealName: "Bữa phụ", description: "Chuối" };
const adjustment = { foodId: id, amountGrams: 1 };
const plan = { mode: "follow_plan", status: "changed", plannedMealKey: "meal-1" };

it("chỉ nhận lệnh đúng chế độ, một ảnh, ngày và UUID hợp lệ", () => {
  expect(schema.mealParams.safeParse({ dateKey: "2026-02-29", entryId: randomUUID() }).success).toBe(false);
  expect(schema.mealParams.safeParse({ dateKey: "2026-02-28", entryId: "bad" }).success).toBe(false);
  for (const entry of [manual, { ...manual, photoId: id }, { ...manual, photoId: null },
    plan, { ...plan, adjustments: [adjustment] }, { mode: "recipe", recipeId: id, status: "eaten" }]) {
    expect(schema.mealRequest.safeParse(entry).success).toBe(true);
  }
  for (const entry of [{ ...manual, editCount: 0 }, { ...manual, description: " " },
    { ...manual, photoId: [id] }, { ...manual, status: "skipped" }, { ...manual, note: "a".repeat(241) },
    { ...plan, adjustments: [adjustment, adjustment] }, { ...plan, adjustments: Array(9).fill(adjustment) },
    { ...plan, adjustments: [{ ...adjustment, amountGrams: 1001 }] }, { ...plan, recipeId: id }]) {
    expect(schema.mealRequest.safeParse(entry).success).toBe(false);
  }
});

it("giới hạn dữ liệu phụ trợ và lệnh nộp", () => {
  expect(schema.mealSearchQuery.safeParse({ search: "gà", limit: "50" }).success).toBe(true);
  for (const query of [{ limit: "51" }, { page: "0" }, { ownerId: id }, { search: "a".repeat(101) }]) {
    expect(schema.mealSearchQuery.safeParse(query).success).toBe(false);
  }
  expect(schema.nutritionSubmitRequest.safeParse({ requestId: randomUUID(), expectedRevision: 1 }).success).toBe(true);
  expect(schema.nutritionSubmitRequest.safeParse({ requestId: randomUUID(), expectedRevision: -1 }).success).toBe(false);
});

it("bình luận dùng mã chống ghi đè riêng, không công khai revision", () => {
  const command = { targetType: "daily_journal", targetId: id, requestId: randomUUID(), body: "Cảm ơn" };
  expect(schema.commentCreateRequest.safeParse(command).success).toBe(true);
  expect(schema.commentCreateRequest.safeParse({ ...command, actorId: id }).success).toBe(false);
  expect(schema.commentCreateRequest.safeParse({ ...command, body: "x".repeat(2001) }).success).toBe(false);
  expect(schema.commentEditRequest.safeParse({ requestId: randomUUID(), body: "a", revision: 1 }).success).toBe(false);
});
