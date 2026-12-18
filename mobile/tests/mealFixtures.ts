import type { CoachingComment, MealDay, MealEntry, MealRequest, PlannedMeal } from "@htcoaching/contracts";
import { randomUUID } from "node:crypto";

export const totals = { calories: 320, carb: 45, protein: 20, fat: 7 };
export const planned: PlannedMeal = {
  key: "breakfast", name: "Bữa sáng", totals,
  foods: [{ foodId: "e".repeat(24), label: "Yến mạch", amountGrams: 60, nutrition: totals }],
};
export const emptyDay: MealDay = {
  dateKey: "2026-12-18", journalId: null, revision: 0, canEdit: true, accessMode: "coaching",
  submittedAt: null, assignment: null, entries: [], dailyTotals: { calories: 0, carb: 0, protein: 0, fat: 0 },
};
export const manual: MealRequest = { mode: "manual", status: "eaten", mealName: "Bữa trưa", description: "Cơm cá" };
export const logged: MealEntry = {
  ...manual, label: "Bữa trưa", entryId: randomUUID(), editCount: 0, recordedAt: "2026-12-18T05:00:00.000Z",
  note: "Ít dầu", mealName: "Bữa trưa", description: "Cơm cá", actualTotals: null, actualFoods: [],
  recipeId: null, plannedMealKey: "", photoId: "c".repeat(24),
};
export const mealDay: MealDay = {
  ...emptyDay, journalId: "d".repeat(24), revision: 4, entries: [logged],
  assignment: { id: "a".repeat(24), title: "Thực đơn mùa đông", meals: [planned], totals },
};
export const comment: CoachingComment = {
  id: "f".repeat(24), actorRole: "trainer", isMine: false, body: "Em nhớ bổ sung rau nhé.",
  status: "visible", createdAt: "2026-12-18T05:01:00.000Z", editedAt: null,
};
export const thread = { items: [comment], canComment: true, pagination: { page: 1, limit: 20, total: 1 } };
