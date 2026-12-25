import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";

import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  withAuth,
} from "../../__tests__/setup.js";
import { exerciseSuggestionLimiter } from "../../middlewares/rateLimit.js";
import ExerciseSuggestion from "../../models/ExerciseSuggestion.js";
import exerciseSuggestionRoutes from "../exerciseSuggestion.routes.js";

const TEST_CSRF = "test-exercise-suggestion-csrf";

const anonymousSuggestion = (app, body) =>
  request(app)
    .post("/api/exercise-suggestions")
    .set("Cookie", [`csrfToken=${TEST_CSRF}`])
    .set("X-CSRF-Token", TEST_CSRF)
    .send(body);

describe("exercise suggestion route contracts", () => {
  let app;

  beforeAll(async () => {
    await setupTestDB();
    app = createTestApp();
    app.use("/api/exercise-suggestions", exerciseSuggestionRoutes);
  });

  afterEach(async () => {
    await exerciseSuggestionLimiter.resetKey("127.0.0.1");
    await clearCollections();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  test("rejects a public mutation without CSRF before writing", async () => {
    const response = await request(app)
      .post("/api/exercise-suggestions")
      .send({ name: "Incline row" });

    expect(response.status).toBe(403);
    expect(await ExerciseSuggestion.countDocuments()).toBe(0);
  });

  test("rejects unknown or unbounded public fields", async () => {
    const response = await anonymousSuggestion(app, {
      name: "Incline row",
      description: "x".repeat(1001),
      status: "approved",
    });

    expect(response.status).toBe(400);
    expect(await ExerciseSuggestion.countDocuments()).toBe(0);
  });

  test("normalizes and stores an anonymous suggestion through the bounded contract", async () => {
    const response = await anonymousSuggestion(app, {
      name: "  Incline row  ",
      muscleGroup: "  Back  ",
      description: "  Add a chest-supported variation.  ",
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "Incline row",
      muscleGroup: "Back",
      description: "Add a chest-supported variation.",
      status: "pending",
    });
  });

  test("keeps anonymous submissions independent even when the names match", async () => {
    const body = { name: "Incline row" };
    const first = await anonymousSuggestion(app, body);
    const second = await anonymousSuggestion(app, body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data._id).not.toBe(first.body.data._id);
    expect(await ExerciseSuggestion.countDocuments({ suggestedBy: null })).toBe(2);
  });

  const suggest = (accessToken, name, description) =>
    withAuth(request(app).post("/api/exercise-suggestions"), accessToken)
      .send({ name, description });

  test("returns the original pending suggestion on retry and treats regex characters literally", async () => {
    const { accessToken, user } = await createTestUser();
    const first = await suggest(accessToken, "Kéo   tạ (A+B) [2].*", "Bản đầu");
    const retry = await suggest(accessToken, "  KÉO\ttạ (a+b) [2].*  ", "Gửi lại");
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      success: true, message: "Cảm ơn bạn đã góp ý!",
      data: { suggestedBy: user.id, status: "pending", description: "Bản đầu" },
    });
    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
    expect(await ExerciseSuggestion.countDocuments()).toBe(1);

    const different = await suggest(accessToken, "Kéo tạ (A+B) [2].* ngang");
    expect(different.status).toBe(201);
    expect(await ExerciseSuggestion.countDocuments()).toBe(2);
  });

  test("keeps the admin note private when retrying a pending suggestion", async () => {
    const { accessToken, user } = await createTestUser();
    const pending = await ExerciseSuggestion.create({
      name: "Incline\u00a0row", suggestedBy: user.id, adminNote: "Nội bộ",
    });
    const retry = await suggest(accessToken, "Incline row");
    expect(retry.status).toBe(201);
    expect(retry.body.data).toMatchObject({ _id: pending.id, adminNote: "" });
    expect((await ExerciseSuggestion.findById(pending.id)).adminNote).toBe("Nội bộ");
  });

  test("separates accounts and distinct names even when one matches a regex in the other", async () => {
    const first = await createTestUser();
    const second = await createTestUser({ email: "second@example.com" });
    expect((await suggest(first.accessToken, "Row A")).status).toBe(201);
    expect((await suggest(second.accessToken, "Row A")).status).toBe(201);
    expect((await suggest(first.accessToken, "Row .*")).status).toBe(201);
    expect(await ExerciseSuggestion.countDocuments({ suggestedBy: first.user.id })).toBe(2);
    expect(await ExerciseSuggestion.countDocuments({ suggestedBy: second.user.id })).toBe(1);
  });

  test.each([
    ["pending", 9, 1],
    ["pending", 11, 2],
    ["approved", 1, 2],
    ["rejected", 1, 2],
  ])("rechecks %s suggestions after %i minutes", async (status, minutes, count) => {
    const { accessToken, user } = await createTestUser();
    const name = "Incline row";
    await ExerciseSuggestion.create({
      name, suggestedBy: user.id, status, createdAt: new Date(Date.now() - minutes * 60_000),
    });
    const response = await suggest(accessToken, name);
    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe("pending");
    expect(await ExerciseSuggestion.countDocuments({ suggestedBy: user.id })).toBe(count);
  });

  test("bounds admin pagination before executing the list query", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });

    const response = await withAuth(
      request(app).get("/api/exercise-suggestions?limit=100000&search=(a+)+$"),
      accessToken,
    );

    expect(response.status).toBe(400);
  });

  test("rejects an invalid admin status update before mutation", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });
    const suggestion = await ExerciseSuggestion.create({ name: "Incline row" });

    const response = await withAuth(
      request(app).patch(`/api/exercise-suggestions/${suggestion._id}/status`),
      accessToken,
    ).send({ status: "published", adminNote: "x".repeat(1001) });

    expect(response.status).toBe(400);
    expect((await ExerciseSuggestion.findById(suggestion._id)).status).toBe(
      "pending",
    );
  });

  test("rejects an invalid admin delete identifier before reaching MongoDB", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });

    const response = await withAuth(
      request(app).delete("/api/exercise-suggestions/not-an-object-id"),
      accessToken,
    );

    expect(response.status).toBe(400);
  });
});
