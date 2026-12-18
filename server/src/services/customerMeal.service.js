import DailyJournal from "../models/DailyJournal.js";
import Food from "../models/Food.js";
import Recipe from "../models/Recipe.js";
import { escapeRegex } from "../utils/escapeRegex.js";
import { assertCustomerJournalRead } from "./dailyJournalRead.service.js";
import { isJournalDateEditable } from "./dailyJournalAccess.service.js";
import { toDailyJournalDto } from "./dailyJournalDto.service.js";
import { getOwnedSavedMealPlan, listOwnedSavedMealPlans } from "./savedMealPlan.service.js";

const mealDto = entry => ({
  entryId: entry.entryId, mode: entry.mode, status: entry.status, label: entry.labelSnapshot,
  note: entry.note, mealName: entry.mealName, description: entry.description,
  plannedMealKey: entry.plannedMealKey, recipeId: entry.recipeId, editCount: entry.editCount,
  actualFoods: entry.actualFoods.map(food => ({
    foodId: food.foodId, label: food.labelSnapshot, amountGrams: food.actualAmountGrams,
    nutrition: food.nutrition,
  })),
  actualTotals: entry.actualTotals, recordedAt: entry.recordedAt,
  ...(entry.photoId ? { photoId: entry.photoId } : {}),
});

const assignedPlan = async (ownerId, assignment) => {
  if (!assignment) return null;
  const plan = await getOwnedSavedMealPlan({ ownerId, planId: assignment.savedMealPlanId });
  return {
    id: plan._id, title: assignment.titleSnapshot, totals: plan.totals,
    meals: plan.meals.map(({ key, name, foods, totals }) => ({ key, name, foods, totals })),
  };
};

export const customerMealDay = async (actor, dateKey, saved) => {
  const { accessMode } = await assertCustomerJournalRead(actor.id, actor.role);
  const journal = saved ?? toDailyJournalDto(
    await DailyJournal.findOne({ clientId: actor.id, dateKey }).select("nutrition revision dateKey").lean(),
  );
  const { entries, dailyTotals, submittedAt, assignment } = journal?.nutrition ?? toDailyJournalDto({}).nutrition;
  return {
    dateKey, accessMode, journalId: journal?._id ?? null, revision: journal?.revision ?? 0,
    canEdit: process.env.TODAY_JOURNAL_WRITES_ENABLED === "true" && isJournalDateEditable(dateKey)
      && (accessMode === "self_managed" || !submittedAt),
    assignment: await assignedPlan(actor.id, assignment),
    entries: entries.map(mealDto), dailyTotals, submittedAt,
  };
};

const pageOptions = query => ({ page: Number(query.page ?? 1), limit: Number(query.limit ?? 20) });

export const customerPlans = async (ownerId, query) => {
  const result = await listOwnedSavedMealPlans({ ownerId, ...pageOptions(query) });
  return { ...result, items: result.items.map(plan => ({ id: plan._id, title: plan.title })) };
};

const listOptions = async (Model, filter, field, query) => {
  const { page, limit } = pageOptions(query);
  const [records, total] = await Promise.all([
    Model.find(filter).select(field).sort({ [field]: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(filter),
  ]);
  return { page, limit, total, items: records.map(item => ({ id: String(item._id), [field]: item[field] })) };
};

export const customerFoods = query => {
  const search = escapeRegex(query.search);
  return listOptions(Food, search ? { label: { $regex: search, $options: "i" } } : {}, "label", query);
};

export const customerRecipes = query => {
  const search = escapeRegex(query.search);
  const filter = { isPublished: true };
  if (search) {
    const matches = { $regex: search, $options: "i" };
    filter.$or = [{ name: matches }, { nameEn: matches }];
  }
  return listOptions(Recipe, filter, "name", query);
};
