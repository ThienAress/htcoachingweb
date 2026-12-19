import { expect, it } from "vitest";
import {
  calculateAdjustedCalories, calculateBmr, calculateMacroSet, calculateTdeeEstimate, createDefaultTdeeForm,
  getDefaultCalorieAdjustment, isTdeeInputWithinLimits, recommendActivityBand, updateTrainingEvidence,
} from "../src/tdee.js";

// Mốc lấy từ trình tự tính của trang TDEE trước khi tách hàm. BMR chưa làm tròn khi nhân.
const bands = [
  ["mostly_seated", "under_5000", "sedentary", 1.2],
  ["mixed", "between_5000_7999", "light", 1.4],
  ["mostly_moving", "between_8000_11999", "moderate", 1.55],
  ["physical_work", "between_8000_11999", "active", 1.7],
  ["physical_work", "at_least_12000", "very_active", 1.85],
] as const;
const adjustments = { gain_muscle: 300, gain_weight: 500, lose_fat: -300, lose_weight: -500, maintain: 0 };

it.each([["Nam", 1622.5], ["Nữ", 1456.5]] as const)("trùng web cho %s, năm mức vận động và năm mục tiêu", (gender, basal) => {
  const form = { ...createDefaultTdeeForm(), gender, weight: "70.5", height: "170", age: "30" };
  expect(calculateBmr(form)).toBe(basal);
  for (const [dailyMovement, steps, key, multiplier] of bands) {
    const trainingFrequency = key === "very_active" ? "five_plus" : "none";
    const evidence = updateTrainingEvidence({ ...form, dailyMovement, steps,
      trainingDuration: "over_60", trainingIntensity: "vigorous" }, "trainingFrequency", trainingFrequency);
    const band = recommendActivityBand(evidence);
    expect(band?.key).toBe(key);
    const estimate = calculateTdeeEstimate(calculateBmr(form), band);
    const daily = Math.round(basal * multiplier);
    expect(estimate?.estimate).toBe(daily);
    for (const [goal, adjustment] of Object.entries(adjustments)) {
      expect(calculateAdjustedCalories(daily, getDefaultCalorieAdjustment(goal))).toBe(daily + adjustment);
    }
  }
});

it("giữ công thức theo khối nạc, biên mục tiêu, chuẩn hóa khi đổi tần suất", () => {
  const form = { ...createDefaultTdeeForm(), formula: "Katch-McArdle", weight: "75", bodyfat: "20" };
  expect(calculateBmr(form)).toBeCloseTo(1666);
  expect(calculateMacroSet(2000)?.["Moderate-carb"]).toEqual({ protein: 150, carb: 175, fat: 78 });
  expect(calculateAdjustedCalories(2300, -1500)).toBe(800);
  expect(calculateAdjustedCalories(4500, 1500)).toBe(6000);
  expect(calculateAdjustedCalories(2299, -1500)).toBeNull();
  expect(calculateAdjustedCalories(4501, 1500)).toBeNull();
  expect(isTdeeInputWithinLimits("age", 12)).toBe(false);
  expect(isTdeeInputWithinLimits("age", 13)).toBe(true);
  const rest = updateTrainingEvidence(form, "trainingFrequency", "none");
  expect(updateTrainingEvidence(rest, "trainingFrequency", "one_two").trainingIntensity).toBe("");
  expect(recommendActivityBand(rest)).toBeNull();
});
