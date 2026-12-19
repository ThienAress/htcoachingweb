import { z } from "zod";
import { errorEnvelope, successEnvelope } from "./common.js";

export const mealScanKey = z.uuid();
const ingredient = z.strictObject({
  name: z.string().trim().min(1).max(80),
  grams: z.number().min(1).max(3000),
});
export const mealScanRequest = z.strictObject({
  providerDataUseAccepted: z.literal(true),
  declaredIngredients: z.array(ingredient).max(8).optional(),
});

const quotaFields = {
  limit: z.int().positive(),
  remaining: z.int().nonnegative(),
  resetAt: z.iso.datetime().nullable(),
};
const usage = z.strictObject({
  ...quotaFields,
  serviceKey: z.enum(["meal_scan", "ai_credits"]),
  tier: z.string().min(1).max(64),
  windows: z.array(z.strictObject({
    ...quotaFields,
    key: z.string(),
    period: z.string(),
    periodLabel: z.string(),
  })).min(1).max(3),
});
const quota = z.strictObject({
  creditCost: z.int().positive(),
  remainingScans: z.int().nonnegative(),
  credits: usage,
  trial: usage.nullable(),
});
export const mealScanQuotaResponse = successEnvelope(quota);
export const mealScanLimitError = errorEnvelope.extend({
  meta: z.strictObject({ quota: usage, credits: usage.optional() }),
});

const range = z.strictObject({
  min: z.number().nonnegative(),
  estimate: z.number().nonnegative(),
  max: z.number().nonnegative(),
});
const macros = z.strictObject({ calories: range, protein: range, carb: range, fat: range });
const declared = z.discriminatedUnion("includedInTotal", [
  ingredient.extend({ includedInTotal: z.literal(false) }),
  ingredient.extend({ includedInTotal: z.literal(true), ...macros.shape }),
]);
const result = z.strictObject({
  mealName: z.string().min(1).max(100),
  imageAssessment: z.strictObject({
    scenario: z.enum(["plated_meal", "shared_meal", "packaged_food", "drink", "dessert", "unknown"]),
    servingsVisible: z.int().min(1).max(20),
  }),
  items: z.array(macros.extend({
    id: z.string().min(1).max(32),
    label: z.string().min(1).max(80),
    note: z.string().max(180),
    portionGrams: range,
  })).min(1).max(8),
  declaredIngredients: z.array(declared).max(8),
  total: macros,
  disclaimer: z.string(),
  allergyDisclaimer: z.string(),
});
export const mealScanResponse = successEnvelope(z.strictObject({ result, quota }));

export type MealScanRequest = z.infer<typeof mealScanRequest>;
export type MealScanQuota = z.infer<typeof quota>;
export type MealScanResult = z.infer<typeof result>;
export type MealScanData = z.infer<typeof mealScanResponse>["data"];
