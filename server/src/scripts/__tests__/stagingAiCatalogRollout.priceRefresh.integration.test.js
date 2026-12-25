import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import Exercise from "../../models/Exercise.js";
import ExerciseReview from "../../models/ExerciseReview.js";
import Food from "../../models/Food.js";
import FoodPriceObservation from "../../models/FoodPriceObservation.js";
import {
  PLAN_043_FIXTURE_KEY,
  STAGING_AI_CATALOG_EXERCISES,
  STAGING_AI_CATALOG_FOODS,
} from "../stagingAiCatalogRollout.contract.js";
import {
  createStagingAiCatalogPriceSource,
  createStagingAiCatalogSource,
} from "../stagingAiCatalogRollout.sourceContract.js";
import {
  applyStagingAiCatalogPlan,
  loadStagingAiCatalogState,
} from "../stagingAiCatalogRollout.mongo.js";
import { buildStagingAiCatalogPlan } from "../stagingAiCatalogRollout.plan.js";
import { verifyStagingAiCatalogPostState } from "../stagingAiCatalogRollout.verify.js";

const OLD_NOW = new Date("2026-09-18T08:00:00.000Z");
const NOW = new Date("2026-12-25T08:00:00.000Z");
const foodId = (index) => new mongoose.Types.ObjectId(
  (index + 1).toString(16).padStart(24, "0"),
);
const macros = ({ macroGroup }) => ({
  protein: macroGroup === "protein" ? 31 : 2,
  carb: macroGroup === "carb" ? 17 : 8,
  fat: macroGroup === "fat" ? 15 : 1,
  calories: 100,
});
const originalSource = () => {
  const source = createStagingAiCatalogSource({
    exercises: STAGING_AI_CATALOG_EXERCISES.map(({ id, name }) => ({
      _id: id,
      name,
      muscleGroup: "Cơ ngực",
      description: "Bodyweight push-up không cần dụng cụ, phù hợp cho người mới bắt đầu.",
      instructions: [{ title: "Chuẩn bị", description: "Giữ thân người thẳng." }],
    })),
    foods: STAGING_AI_CATALOG_FOODS.map((entry, index) => ({
      _id: foodId(index + 10), label: entry.label, ...macros(entry),
    })),
  });
  return {
    ...source,
    prices: source.prices.map((price) => ({
      ...price, regularPriceVnd: 50_000, observedAt: "2026-08-11T00:00:00.000Z",
    })),
  };
};
const collections = () => ({
  exercises: Exercise.collection.find({}).sort({ _id: 1 }).toArray(),
  foods: Food.collection.find({}).sort({ _id: 1 }).toArray(),
  prices: FoodPriceObservation.collection.find({}).sort({ _id: 1 }).toArray(),
});
const snapshot = async () => {
  const entries = Object.entries(collections());
  const rows = await Promise.all(entries.map(([, query]) => query));
  return Object.fromEntries(entries.map(([key], index) => [key, rows[index]]));
};
const refreshPlan = async (now = NOW) => buildStagingAiCatalogPlan({
  operation: "refresh_prices",
  source: createStagingAiCatalogPriceSource(),
  target: await loadStagingAiCatalogState(),
  now,
});

describe("staging AI catalog price refresh", () => {
  let replSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await mongoose.connect(replSet.getUri("catalog_price_refresh"), {
      autoIndex: false,
      autoCreate: false,
    });
    for (const model of [Exercise, ExerciseReview, Food, FoodPriceObservation]) {
      await mongoose.connection.db.createCollection(model.collection.name);
    }
    await Exercise.collection.createIndex({ name: 1 }, { unique: true });
    await Food.collection.createIndex({ label: 1 }, { unique: true });
    await FoodPriceObservation.collection.createIndex(
      { foodId: 1, sourceKey: 1, observedAt: 1 },
      { unique: true },
    );
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet?.stop();
  });

  // Dựng lại đúng tình trạng staging: rollout cũ với giá đã quá 90 ngày.
  beforeEach(async () => {
    await Promise.all([Exercise, ExerciseReview, Food, FoodPriceObservation]
      .map((model) => model.collection.deleteMany({})));
    await Food.collection.insertMany(STAGING_AI_CATALOG_FOODS.map((entry, index) => ({
      _id: foodId(index),
      label: entry.label,
      ...macros(entry),
      allergenProfile: { reviewStatus: "unreviewed", contains: [], mayContain: [] },
      _testCatalogFixture: { managed: true, key: PLAN_043_FIXTURE_KEY },
    })));
    await applyStagingAiCatalogPlan({
      plan: buildStagingAiCatalogPlan({
        operation: "sync",
        source: originalSource(),
        target: await loadStagingAiCatalogState(),
        now: OLD_NOW,
      }),
    });
  });

  it("replaces only the three stale prices when a managed exercise was edited", async () => {
    await Exercise.collection.updateOne(
      { name: "Push-up" },
      { $set: { instructions: [], updatedAt: new Date("2026-10-04T10:50:32.859Z") } },
    );
    const before = await snapshot();
    expect(() => buildStagingAiCatalogPlan({
      operation: "rollback",
      target: { ...before, priceObservations: before.prices },
      now: NOW,
    })).toThrowError(/STAGING_AI_CATALOG_EXERCISE_MARKER_DRIFT/);

    const plan = await refreshPlan();
    expect(plan.summary).toEqual({
      insertExercise: 0,
      updateFood: 0,
      insertPrice: 3,
      deleteExercise: 0,
      restoreFood: 0,
      deletePrice: 3,
      unchanged: 0,
    });
    await applyStagingAiCatalogPlan({ plan });

    const after = await snapshot();
    expect(after.exercises).toEqual(before.exercises);
    expect(after.foods).toEqual(before.foods);
    expect(after.prices).toHaveLength(3);
    const expected = createStagingAiCatalogPriceSource().prices;
    for (const price of after.prices) {
      const { label } = after.foods.find(({ _id }) => _id.equals(price.foodId));
      const manifest = expected.find(({ foodLabel }) => foodLabel === label);
      expect(price).toMatchObject({
        packGrams: manifest.packGrams,
        regularPriceVnd: manifest.regularPriceVnd,
        observedAt: new Date(manifest.observedAt),
      });
    }
    await expect(verifyStagingAiCatalogPostState({
      operation: "refresh_prices",
      source: createStagingAiCatalogPriceSource(),
      target: await loadStagingAiCatalogState(),
      db: mongoose.connection.db,
      now: NOW,
    })).resolves.toMatchObject({ ready: true });
    expect((await refreshPlan()).operations).toEqual([]);
  });

  it("keeps the regular rollback available after a refresh", async () => {
    await applyStagingAiCatalogPlan({ plan: await refreshPlan() });
    const rollback = buildStagingAiCatalogPlan({
      operation: "rollback",
      target: await loadStagingAiCatalogState(),
      now: NOW,
    });
    expect(rollback.summary).toMatchObject({
      deleteExercise: 5, restoreFood: 3, deletePrice: 3,
    });
  });

  it("leaves prices that the rollout does not own untouched", async () => {
    const foreign = {
      foodId: foodId(0),
      sourceKey: "winmart",
      packGrams: 500,
      regularPriceVnd: 60_000,
      sourceUrl: "https://winmart.vn/products/uc-ga",
      observedAt: new Date("2026-12-20T00:00:00.000Z"),
    };
    const { insertedId } = await FoodPriceObservation.collection.insertOne({ ...foreign });
    await applyStagingAiCatalogPlan({ plan: await refreshPlan() });
    expect(await FoodPriceObservation.collection.findOne({ _id: insertedId }))
      .toEqual({ _id: insertedId, ...foreign });
  });

  it.each([
    ["an owned price was edited", FoodPriceObservation, { regularPriceVnd: 1 },
      /STAGING_AI_CATALOG_PRICE_MARKER_DRIFT/],
    ["a managed food profile was edited", Food, { "allergenProfile.sourceUrl": "https://example.test" },
      /STAGING_AI_CATALOG_FOOD_MARKER_DRIFT/],
    ["a managed food lost its marker", Food, { _stagingAiCatalogRollout: null },
      /STAGING_AI_CATALOG_FOOD_MARKER_DRIFT/],
  ])("stops when %s", async (_name, model, change, error) => {
    const row = await model.collection.findOne({ foodId: foodId(0) }) ??
      await model.collection.findOne({ _id: foodId(0) });
    await model.collection.updateOne({ _id: row._id }, { $set: change });
    await expect(refreshPlan()).rejects.toThrowError(error);
  });

  it("refuses to install a manifest that is already stale", async () => {
    await expect(refreshPlan(new Date("2027-03-26T00:00:00.000Z")))
      .rejects.toThrowError(/STAGING_AI_CATALOG_PRICE_SOURCE_STALE/);
  });

  it("commits nothing when the owned prices change after the preflight", async () => {
    const plan = await refreshPlan();
    const last = plan.operations.filter(({ type }) => type === "delete_price").at(-1);
    await FoodPriceObservation.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(last.id) },
      { $set: { regularPriceVnd: 1 } },
    );
    const before = await snapshot();
    await expect(applyStagingAiCatalogPlan({ plan }))
      .rejects.toThrowError(/STAGING_AI_CATALOG_PRICE_ROLLBACK_DRIFT/);
    expect(await snapshot()).toEqual(before);
  });
});
