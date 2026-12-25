import {
  calculateAdjustedCalories, calculateBmr, calculateCaloriesFromMacros, calculateMacroSet,
  calculateTdeeEstimate, isTdeeInputWithinLimits, recommendActivityBand,
  type MealTotals, type TdeeForm,
} from "@htcoaching/contracts";
import { amount } from "../ui/Nutrition";

export const nutrientLabels = { protein: "Đạm (g)", carb: "Tinh bột (g)", fat: "Chất béo (g)" };
export const macros = { protein: "", carb: "", fat: "" };
export type MacroForm = typeof macros;
export const targetKey = (id: string) => ["nutrition-target", id];
export const asText = ({ protein, carb, fat }: MealTotals): MacroForm => ({
  protein: String(protein), carb: String(carb), fat: String(fat),
});
export const macroText = ({ protein, carb, fat }: Pick<MealTotals, "protein" | "carb" | "fat">, first = "Đạm") =>
  first + " " + amount(protein) + " g, tinh bột " + amount(carb) + " g, béo " + amount(fat) + " g";

export function decimal(value: string) {
  const normalized = value.trim().replace(",", ".");
  return /^-?(?:\d+|\d*\.\d+)$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export function manualTarget(form: MacroForm): MealTotals | null {
  const protein = decimal(form.protein || "0");
  const carb = decimal(form.carb || "0");
  const fat = decimal(form.fat || "0");
  if (![protein, carb, fat].every(value => Number.isFinite(value) && value >= 0)) return null;
  const calories = calculateCaloriesFromMacros(protein, carb, fat);
  if (calories < 1 || calories > 20000 || protein > 1000 || fat > 1000 || carb > 2000) return null;
  const rounded = { protein: Math.round(protein), carb: Math.round(carb), fat: Math.round(fat) };
  return Object.values(rounded).some(Boolean) ? { ...rounded, calories } : null;
}

export function estimate(form: TdeeForm) {
  const valid = isTdeeInputWithinLimits;
  if (!form.gender || !form.goal) return { error: "Hãy chọn giới tính và mục tiêu." };
  if (!valid("age", decimal(form.age))) return { error: "Nhập tuổi tròn từ 13 đến 100." };
  if (!valid("heightCm", decimal(form.height))) return { error: "Nhập chiều cao từ 100 đến 250 cm." };
  if (!valid("weightKg", decimal(form.weight))) return { error: "Nhập cân nặng từ 20 đến 350 kg." };
  if (form.formula === "Katch-McArdle" && !valid("bodyFatPercent", decimal(form.bodyfat))) {
    return { error: "Tỉ lệ mỡ cần nằm trong khoảng 1–70%." };
  }
  const band = recommendActivityBand(form);
  if (!band) return { error: "Hãy điền đủ thông tin vận động và tập luyện." };
  const change = decimal(form.customCalorieAdjustment);
  if (!valid("calorieAdjustment", change)) return { error: "Mức điều chỉnh từ −1.500 đến 1.500 kcal." };
  const basal = calculateBmr({
    ...form, height: String(decimal(form.height)), weight: String(decimal(form.weight)),
    bodyfat: String(decimal(form.bodyfat)),
  });
  const daily = calculateTdeeEstimate(basal, band);
  const adjusted = daily && calculateAdjustedCalories(daily.estimate, change);
  if (!daily || adjusted == null) return { error: "Điều chỉnh để mục tiêu từ 800 đến 6.000 kcal." };
  const calories = Math.round(adjusted);
  return {
    bmr: Math.round(basal), daily, band: band.key, calories, plans: calculateMacroSet(calories)!,
  };
}
