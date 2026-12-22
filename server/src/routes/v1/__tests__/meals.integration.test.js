import { randomUUID } from "node:crypto";
import * as schemas from "@htcoaching/contracts";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { clearCollections, createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth } from "../../../__tests__/setup.js";
import Order from "../../../models/Order.js";
import DailyJournal from "../../../models/DailyJournal.js";
import DailyJournalRevision from "../../../models/DailyJournalRevision.js";
import Food from "../../../models/Food.js";
import Recipe from "../../../models/Recipe.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { createSavedMealPlan } from "../../../services/savedMealPlan.service.js";
import { createCoachingComment } from "../../../services/coachingComment.service.js";
import { getVietnamDateKey, addDaysToDateKey } from "../../../utils/dateKey.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.use("/api/v1", v1Router, v1ErrorHandler);
const call = (method, path) => request(app)[method]("/api/v1" + path);
const day = getVietnamDateKey();
const base = "/daily-journals/" + day;
const nutrition = base + "/nutrition";
const assign = nutrition + "/assignment";
const submit = nutrition + "/submit";
const meal = (id = randomUUID()) => base + "/meals/" + id;
const manual = { mode: "manual", status: "eaten", description: "Chuối" };
const comments = "/coaching-comments";
const thread = comments + "/daily_journal/";
const command = expectedRevision => ({ expectedRevision, requestId: randomUUID() });
let member;
let trainer;
let access;
const send = (method, path) => call(method, path).set("Authorization", "Bearer " + access);
const data = (response, schema, status = 200) => {
  expect(response.status, response.body.code).toBe(status);
  expect(schema.safeParse(response.body).success).toBe(true);
  expect(JSON.stringify(response.body)).not.toMatch(/"(_id|__v|email|actorId|clientId|ownerId|trainerId|storageKey|wellness|notes|lineageKey)":/);
  return response.body.data;
};
const read = response => data(response, schemas.mealDayResponse);

beforeAll(setupTestDB);
beforeEach(async () => {
  vi.stubEnv("TODAY_JOURNAL_WRITES_ENABLED", "true");
  vi.stubEnv("TODAY_MEAL_PLAN_WRITES_ENABLED", "true");
  vi.stubEnv("TODAY_COMMENT_WRITES_ENABLED", "true");
  member = await createTestUser();
  trainer = (await createTestUser({ role: "trainer", email: "coach-meals@example.com" })).user;
  const { user } = member;
  await Order.create({
    userId: user.id, trainerId: trainer.id, name: user.name, email: user.email,
    package: "PT", sessions: 5, totalSessions: 5, status: "approved",
  });
  access = (await createAppSession(user, { clientType: "ios" })).data.accessToken;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await clearCollections();
});
afterAll(teardownTestDB);

it("cả 11 thao tác chỉ nhận Bearer và từ chối tham số không hợp lệ", async () => {
  const id = member.user.id;
  for (const [method, path] of [
    ["get", nutrition], ["put", meal()], ["post", submit], ["put", assign],
    ["get", "/saved-meal-plans"], ["get", "/foods"], ["get", "/recipes"],
    ["get", thread + id], ["post", comments], ["patch", comments + "/" + id], ["delete", comments + "/" + id],
  ]) {
    expect((await call(method, path)).status, path).toBe(401);
    expect((await withAuth(call(method, path), member.accessToken)).status, path).toBe(401);
    expect((await send(method, path + "?ownerId=bad")).status, path).toBe(400);
  }
  expect((await send("put", meal("bad")).send(manual)).status).toBe(400);
  expect((await send("put", meal()).send({ ...manual, editCount: 0 })).status).toBe(400);
  expect((await send("get", "/daily-journals/2026-02-30/nutrition")).status).toBe(400);
  expect((await send("get", thread + "abc")).status).toBe(400);
  expect((await send("post", submit).send({})).status).toBe(400);
  vi.stubEnv("TODAY_DASHBOARD_ENABLED", "false");
  expect((await send("get", nutrition)).status).toBe(503);
});

it("ghi đồng thời cùng mã chỉ thêm một bữa, một lượt sửa, giữ cả bữa khác", async () => {
  expect(read(await send("get", nutrition))).toMatchObject({ entries: [], revision: 0, canEdit: true });
  const path = meal();
  const repeat = async body => Promise.all([send("put", path).send(body), send("put", path).send(body)]);
  const [a, b] = (await repeat(manual)).map(read);
  expect(a.entries).toHaveLength(1);
  expect(b.entries).toEqual(a.entries);
  expect(b.revision).toBe(1);
  const edit = { ...manual, description: "Táo" };
  const [c, d] = (await repeat(edit)).map(read);
  expect(c.entries[0].editCount).toBe(1);
  expect(d.revision).toBe(2);
  expect(await DailyJournalRevision.countDocuments()).toBe(2);
  const denied = await send("put", path).send(manual);
  expect(denied.status).toBe(409);
  expect(denied.body.code).toBe("MEAL_EDIT_LIMIT_REACHED");
  const pair = await Promise.all([send("put", meal()).send(manual), send("put", meal()).send(manual)]);
  expect(pair.map(r => r.status)).toEqual([200, 200]);
  expect(read(await send("get", nutrition)).entries).toHaveLength(3);
});

it("giới hạn 10 mục, ngày, nộp lặp và khoá báo cáo", async () => {
  const old = "/daily-journals/" + addDaysToDateKey(day, -8) + "/meals/" + randomUUID();
  expect((await send("put", old).send(manual)).status).toBe(409);
  const path = meal();
  read(await send("put", path).send(manual));
  for (let i = 1; i < 10; i++) read(await send("put", meal()).send(manual));
  expect((await send("put", meal()).send(manual)).status).toBe(409);
  const body = command(10);
  expect(read(await send("post", submit).send(body)).canEdit).toBe(false);
  expect(read(await send("post", submit).send(body)).revision).toBe(11);
  expect(read(await send("put", path).send(manual)).revision).toBe(11);
  const changed = await send("put", path).send({ ...manual, note: "Thêm" });
  expect(changed.status).toBe(409);
  expect(changed.body.code).toBe("DAY_LOCKED");
  expect(await DailyJournal.countDocuments()).toBe(1);
});

it("chỉ đọc thực đơn của mình, dùng dữ liệu chuẩn và công thức công khai", async () => {
  const food = await Food.create({ label: "Gà", protein: 20, carb: 0, fat: 5, calories: 125 });
  const recipe = await Recipe.create({ name: "Món gà", slug: "mon-ga", isPublished: true });
  await Recipe.create({ name: "Món gà khác", slug: "mon-ga-khac", isPublished: false });
  const input = {
    requestId: randomUUID(), title: "Thực đơn",
    meals: [{ key: "meal-1", name: "Sáng", type: "breakfast", foods: [{ foodId: food.id, amountGrams: 200 }] }],
  };
  const plan = (await createSavedMealPlan({ actor: member.user, input })).data;
  const other = (await createSavedMealPlan({ actor: trainer, input })).data;
  expect(data(await send("get", "/saved-meal-plans"), schemas.mealPlanListResponse).total).toBe(1);
  expect(data(await send("get", "/foods?search=" + encodeURIComponent("gà")), schemas.mealFoodsResponse).total).toBe(1);
  expect(data(await send("get", "/recipes?search=" + encodeURIComponent("gà")), schemas.mealRecipesResponse).total).toBe(1);
  expect((await send("put", assign).send({ ...command(0), savedMealPlanId: other._id })).status).toBe(404);
  const assigned = read(await send("put", assign).send({ ...command(0), savedMealPlanId: plan._id }));
  expect(assigned.assignment.meals[0].foods[0].amountGrams).toBe(200);
  const body = {
    mode: "follow_plan", status: "eaten", plannedMealKey: "meal-1",
    adjustments: [{ foodId: food.id, amountGrams: 150 }], actualTotals: { calories: 999 },
  };
  const path = meal();
  const saved = read(await send("put", path).send(body));
  expect(saved.dailyTotals).toEqual({ protein: 30, fat: 7.5, carb: 0, calories: 187.5 });
  expect(read(await send("put", path).send(body)).revision).toBe(2);
  const skipped = read(await send("put", path).send({ ...body, status: "skipped" }));
  expect(skipped.dailyTotals.calories).toBe(0);
  const changed = read(await send("put", path).send({ ...body, status: "changed" }));
  expect(changed.entries[0].status).toBe("changed");
  expect(changed.entries[0].actualFoods[0].amountGrams).toBe(150);
  expect(changed.dailyTotals.calories).toBe(0);
  const forged = { ...body, adjustments: [{ foodId: member.user.id, amountGrams: 1 }] };
  expect((await send("put", path).send(forged)).status).toBe(422);
  expect((await send("put", path).send({ ...body, adjustments: Array(9).fill(body.adjustments[0]) })).status).toBe(400);
  const recipeDay = read(await send("put", meal()).send({ mode: "recipe", status: "eaten", recipeId: recipe.id }));
  expect(recipeDay.entries[1].recipeId).toBe(recipe.id);
});

it("nộp đúng bữa đã ghi sau khi gỡ thực đơn khỏi ngày", async () => {
  const food = await Food.create({ label: "Gà", protein: 20, carb: 0, fat: 5, calories: 125 });
  const { data: plan } = await createSavedMealPlan({
    actor: member.user,
    input: {
      requestId: randomUUID(), title: "Thực đơn",
      meals: [{ key: "meal-1", name: "Sáng", type: "breakfast", foods: [{ foodId: food.id, amountGrams: 200 }] }],
    },
  });
  read(await send("put", assign).send({ ...command(0), savedMealPlanId: plan._id }));
  const saved = read(await send("put", meal()).send({
    mode: "follow_plan", status: "eaten", plannedMealKey: "meal-1",
    adjustments: [{ foodId: food.id, amountGrams: 150 }],
  }));
  const detached = read(await send("put", assign).send({ ...command(saved.revision), savedMealPlanId: null }));
  expect(detached.assignment).toBeNull();
  const submitted = read(await send("post", submit).send(command(detached.revision)));
  expect(submitted.submittedAt).toBeTruthy();
  expect(submitted.entries).toEqual(saved.entries);
  expect(submitted.dailyTotals.calories).toBe(187.5);
});

it("nộp báo cáo giữ nguyên tên món đã ăn khi công thức ngừng công bố", async () => {
  const recipe = await Recipe.create({ name: "Cháo gà", slug: "chao-ga", isPublished: true });
  const saved = read(await send("put", meal()).send({ mode: "recipe", status: "eaten", recipeId: recipe.id }));
  await Recipe.updateOne({ _id: recipe.id }, { isPublished: false });
  const submitted = read(await send("post", submit).send(command(saved.revision)));
  expect(submitted.submittedAt).toBeTruthy();
  expect(submitted.entries).toEqual(saved.entries);
  expect(submitted.entries[0].label).toBe("Cháo gà");
});

it("nhận xét đúng chủ, tạo, sửa, gỡ và chặn thay đổi cũ", async () => {
  const targetId = read(await send("put", meal()).send(manual)).journalId;
  const other = await DailyJournal.create({ clientId: trainer.id, dateKey: day });
  const body = { targetId, targetType: "daily_journal", requestId: randomUUID(), body: "Cảm ơn" };
  expect((await send("get", thread + other.id)).status).toBe(404);
  expect((await send("post", comments).send({ ...body, targetId: other.id })).status).toBe(404);
  expect((await send("post", comments).send({ ...body, body: "<b>test</b>" })).status).toBe(400);
  await createCoachingComment({ ...body, actor: { id: trainer.id, role: "trainer", canActAsTrainer: true } });
  const created = data(await send("post", comments).send(body), schemas.commentResponse, 201);
  expect(data(await send("post", comments).send(body), schemas.commentResponse).id).toBe(created.id);
  const list = data(await send("get", thread + targetId), schemas.commentThreadResponse);
  expect(list.canComment).toBe(true);
  expect(list.items).toHaveLength(2);
  expect(list.items[0].editKey).toBeUndefined();
  expect(JSON.stringify(list)).not.toContain('"revision"');
  const edit = { requestId: randomUUID(), editKey: created.editKey, body: "Đã đọc" };
  const foreign = comments + "/" + list.items[0].id;
  expect((await send("patch", foreign).send(edit)).status).toBe(404);
  expect((await send("delete", foreign).send({ requestId: randomUUID(), editKey: created.editKey })).status).toBe(404);
  const path = comments + "/" + created.id;
  const changed = data(await send("patch", path).send(edit), schemas.commentResponse);
  expect(changed.body).toBe(edit.body);
  expect(data(await send("patch", path).send(edit), schemas.commentResponse)).toEqual(changed);
  expect((await send("patch", path).send({ ...edit, requestId: randomUUID() })).status).toBe(409);
  const deletion = { requestId: randomUUID(), editKey: changed.editKey };
  const removed = await send("delete", path).send(deletion);
  expect(data(await send("delete", path).send(deletion), schemas.commentResponse).status).toBe("removed");
  expect(data(removed, schemas.commentResponse)).toMatchObject({ body: "", status: "removed" });
});
