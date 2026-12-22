import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  mealFoodsResponse, mealPlanListResponse, mealRecipesResponse, mealSettingsResponse, mealSuggestionResponse,
  recipeDetailResponse, recipeFiltersResponse, savedPlanResponse,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import Food from "../../../models/Food.js";
import Recipe from "../../../models/Recipe.js";
import SavedMealPlan from "../../../models/SavedMealPlan.js";
import { customerFixture, data } from "./customerFixture.js";

const settings = "/meal-plan-preferences/me";
const plans = "/saved-meal-plans";
const suggestions = "/meal-plan-suggestions";
const preferences = { allergyStatus: "none_known", allergens: [], otherAllergenText: "", budgetVndPerDay: null };
const target = { calories: 1940, protein: 150, carb: 200, fat: 60 };
const catalog = () => Food.create([
  { label: "Cơm", protein: 2, carb: 28, fat: 0, calories: 120 },
  { label: "Ức gà", protein: 31, carb: 0, fat: 3, calories: 151 },
  { label: "Dầu ô liu", protein: 0, carb: 0, fat: 100, calories: 900 },
  { label: "Trứng", protein: 13, carb: 1, fat: 10, calories: 146 },
]);

describe("Công cụ dinh dưỡng trên app", () => {
  const f = customerFixture();
  const review = async (patch = {}) => data(await f.send("put", settings).send({ ...preferences, ...patch }), mealSettingsResponse);

  it("tám thao tác bắt buộc Bearer và chặn truy vấn thừa", async () => {
    await f.checkRoutes([
      ["get", settings], ["put", settings], ["delete", settings], ["post", suggestions],
      ["get", plans + "/" + f.user.id], ["post", plans], ["get", "/recipes/filters"], ["get", "/recipes/pho"],
    ]);
  });

  it("giữ danh sách cũ, lọc và đọc riêng công thức công khai với macro cả món", async () => {
    await Recipe.create({ name: "Ẩn", category: "Nháp", slug: "an", area: "Khác" });
    const item = await Recipe.create({
      name: "Phở gà", nameEn: "Chicken noodles", slug: "pho-ga", category: "Món nước",
      area: "Vietnamese", isPublished: true, thumbnail: "https://res.cloudinary.com/test/pho.jpg",
      thumbnailPublicId: "hidden", instructions: ["Nấu nước dùng"], ingredients: [{ name: "Gà" }],
      nutrition: { ...target, sugars: 2, salt: 3, additional: [{ label: "Canxi", value: 50, unit: "mg" }] },
    });
    await Recipe.create({ name: "Đậu", slug: "dau", isPublished: true, thumbnail: "https://example.org/a" });
    const old = data(await f.send("get", "/recipes?search=Chicken"), mealRecipesResponse);
    expect(old.items).toEqual([{ id: item.id, name: "Phở gà" }]);
    const filters = data(await f.send("get", "/recipes/filters"), recipeFiltersResponse);
    expect(filters).toEqual({ areas: ["Việt Nam"], categories: ["Món nước"] });
    const list = data(await f.send("get", "/recipes?view=catalog").query({
      search: "Chicken", area: "Việt Nam", category: "Món nước",
    }), mealRecipesResponse);
    expect(list.items).toMatchObject([{ details: { slug: "pho-ga", area: "Việt Nam" } }]);
    const detail = data(await f.send("get", "/recipes/pho-ga"), recipeDetailResponse);
    expect(detail.nutrition).toMatchObject({ ...target, additional: [{ value: 0.05, unit: "g" }] });
    expect(detail.instructions).toEqual(["Nấu nước dùng"]);
    expect(data(await f.send("get", "/recipes/dau"), recipeDetailResponse)).toMatchObject({ thumbnail: null, nutrition: null });
    expect((await f.send("get", "/recipes/an")).status).toBe(404);
  });

  it("khóa khi thiếu xác nhận, chưa chắc, có dị ứng lạ hoặc không còn đủ nhóm, giữ lượt", async () => {
    await f.endCoaching();
    const { usage, preferences: empty } = data(await f.send("get", settings), mealSettingsResponse);
    expect(empty.reviewedAt).toBeNull();
    expect(usage.remaining).toBe(1);
    const input = { target, mealCount: 3, remaining: usage.remaining };
    for (const patch of [{ allergyStatus: "unsure" }, { allergyStatus: "declared", otherAllergenText: "Món lạ" }, {}]) {
      const result = await review(patch);
      const res = await f.send("post", suggestions).send({ ...input, reviewedAt: result.preferences.reviewedAt });
      expect(res.status).toBe(422);
      expect(data(await f.send("get", settings), mealSettingsResponse).usage.remaining).toBe(1);
    }
    const cleared = data(await f.send("delete", settings), mealSettingsResponse);
    expect(cleared.preferences.allergyStatus).toBeNull();
    expect((await f.send("get", "/foods?view=builder")).status).toBe(422);
  });

  it("gợi ý chỉ dùng thực phẩm được phép, trừ lượt nguyên tử cùng web và đọc lại tier", async () => {
    await catalog();
    const { preferences: { reviewedAt }, usage } = await review({ allergyStatus: "declared", allergens: ["egg"] });
    expect(usage.remaining).toBeNull();
    const foods = data(await f.send("get", "/foods?view=builder"), mealFoodsResponse);
    expect(foods.items).toHaveLength(3);
    expect(foods.items.find(food => food.label === "Cơm").nutrients.carb).toBe(28);
    await f.endCoaching();
    const suggest = () => f.send("post", suggestions).send({ target, reviewedAt, remaining: 1, mealCount: 3 });
    const results = await Promise.all([suggest(), suggest()]);
    expect(results.map(r => r.status).sort()).toEqual([200, 403]);
    const suggestion = data(results.find(r => r.status === 200), mealSuggestionResponse);
    expect(suggestion.meals).toHaveLength(3);
    expect(JSON.stringify(suggestion)).not.toContain("Trứng");
    expect(suggestion.usage).toMatchObject({ remaining: 0, serviceKey: "meal_plan", resetAt: null });
    expect(data(await f.send("get", settings), mealSettingsResponse).usage.remaining).toBe(0);
    expect((await suggest()).status).toBe(403);
  });

  it("tự tính dinh dưỡng, chống lưu trùng, kiểm chủ và điều kiện ngay lúc lưu", async () => {
    const [rice, , , egg] = await catalog();
    vi.stubEnv("TODAY_MEAL_PLAN_WRITES_ENABLED", "false");
    const result = await review({ allergyStatus: "declared", allergens: ["egg"] });
    const { reviewedAt } = result.preferences;
    const save = body => f.send("post", plans).send(body);
    const meal = { key: "sang", type: "breakfast", name: "Sáng", foods: [{ foodId: rice.id, amountGrams: 150 }] };
    const input = { title: "Thực đơn mẫu", target: null, requestId: randomUUID(), reviewedAt, meals: [meal] };
    expect(result.canSave).toBe(false);
    expect((await save(input)).status).toBe(503);
    vi.stubEnv("TODAY_MEAL_PLAN_WRITES_ENABLED", "true");
    expect((await save({ ...input, ownerId: f.trainer.id })).status).toBe(400);
    expect((await save({ ...input, meals: [{ ...meal, foods: [{ foodId: egg.id, amountGrams: 20 }] }] })).status).toBe(422);
    const plan = data(await save(input), savedPlanResponse, 201);
    expect(plan.totals).toEqual({ protein: 3, carb: 42, fat: 0, calories: 180 });
    expect(data(await save(input), savedPlanResponse)).toEqual(plan);
    expect(await SavedMealPlan.countDocuments()).toBe(1);
    const path = plans + "/" + plan.id;
    expect(data(await f.send("get", path), savedPlanResponse)).toEqual(plan);
    const { user } = await createTestUser({ email: "another-plan@example.com" });
    const other = await f.signIn(user);
    expect((await other("get", path)).status).toBe(404);
    expect(data(await other("get", plans), mealPlanListResponse).items).toEqual([]);
    await review({ allergyStatus: "unsure" });
    expect(data(await save(input), savedPlanResponse)).toEqual(plan);
    expect((await save({ ...input, requestId: randomUUID() })).status).toBe(409);
  });
});
