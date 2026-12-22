import { mealDayResponse, mealFoodsResponse, mealPlanListResponse, mealRecipesResponse } from "@htcoaching/contracts";
import { customerFoods, customerMealDay, customerPlans, customerRecipes } from "../../services/customerMeal.service.js";
import { saveDailyJournal, submitDailyJournalNutrition, upsertDailyMeal } from "../../services/dailyJournal.service.js";
import { getRequestActor } from "../../utils/requestActor.js";
import { respond } from "./respond.js";

export const getMealDay = respond(mealDayResponse, req => customerMealDay(getRequestActor(req), req.params.dateKey));
export const listPlans = respond(mealPlanListResponse, req => customerPlans(req.user.id, req.query));
export const listFoods = respond(mealFoodsResponse, req => customerFoods(req.query));
export const listRecipes = respond(mealRecipesResponse, req => customerRecipes(req.query));

const changeDay = command => respond(mealDayResponse, async req => {
  const actor = getRequestActor(req);
  const { dateKey, entryId } = req.params;
  const { data } = await command({ actor, dateKey, entryId, input: req.body });
  return customerMealDay(actor, dateKey, data);
});

export const saveMeal = changeDay(upsertDailyMeal);
export const assignPlan = changeDay(({ actor, dateKey, input }) => {
  const { requestId, expectedRevision, savedMealPlanId } = input;
  const assignment = savedMealPlanId ? { savedMealPlanId } : null;
  return saveDailyJournal({ actor, dateKey, expectedRevision, requestId, patch: { nutrition: { assignment } } });
});
export const submitNutrition = changeDay(({ actor, dateKey, input }) =>
  submitDailyJournalNutrition({ actor, dateKey, expectedRevision: input.expectedRevision, requestId: input.requestId }));
