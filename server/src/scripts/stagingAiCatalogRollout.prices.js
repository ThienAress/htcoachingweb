import {
  STAGING_AI_CATALOG_FOODS,
  stagingAiCatalogError,
} from "./stagingAiCatalogRollout.contract.js";
import {
  hasValidMarkerIntegrity,
  id,
  isOwned,
  marker,
  markerHash,
  priceHash,
  priceIdentity,
  pricePayload,
  profileHash,
} from "./stagingAiCatalogRollout.integrity.js";

export const planPrices = ({ source, target, operations, summary, now }) => {
  const foodIds = new Map((target.foods || []).map((food) => [food.label, id(food._id)]));
  const byIdentity = new Map();
  for (const observation of target.priceObservations || []) {
    const key = `${id(observation.foodId)}|${observation.sourceKey}|${new Date(observation.observedAt).toISOString()}`;
    if (byIdentity.has(key)) {
      throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_IDENTITY_DUPLICATE");
    }
    byIdentity.set(key, observation);
  }
  for (const sourcePrice of source.prices) {
    const observedAt = new Date(sourcePrice.observedAt);
    if (Number.isNaN(observedAt.getTime()) || observedAt > now ||
      observedAt < new Date(now.getTime() - 90 * 86_400_000)) {
      throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_SOURCE_STALE");
    }
    const foodId = foodIds.get(sourcePrice.foodLabel);
    if (!foodId) throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_FOOD_MISSING");
    const desired = pricePayload({ ...sourcePrice, foodId });
    const desiredHash = priceHash(desired);
    const key = `${foodId}|${desired.sourceKey}|${desired.observedAt.toISOString()}`;
    const current = byIdentity.get(key);
    if (current) {
      if (priceHash(current) !== desiredHash) {
        throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_CONTENT_DRIFT");
      }
      if (!isOwned(current, "price")) {
        throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_OWNERSHIP_CONFLICT");
      }
      summary.unchanged += 1;
      continue;
    }
    operations.push({
      type: "insert_price",
      document: {
        ...desired,
        _stagingAiCatalogRollout: marker({
          kind: "price",
          sourceKey: priceIdentity(desired),
          sourceHash: desiredHash,
          priorState: { mode: "inserted" },
          now,
        }),
      },
    });
    summary.insertPrice += 1;
  }
};

const ownedFoods = (target) => STAGING_AI_CATALOG_FOODS.map(({ label }) => {
  const matches = (target.foods || []).filter((food) => food.label === label);
  const [food] = matches;
  if (matches.length !== 1 ||
    !hasValidMarkerIntegrity(food, "food", label) ||
    profileHash(food) !== food._stagingAiCatalogRollout.appliedHash) {
    throw stagingAiCatalogError("STAGING_AI_CATALOG_FOOD_MARKER_DRIFT");
  }
  return food;
});

/**
 * Chỉ thay các quan sát giá do rollout sở hữu. Exercise và Food không bị ghi; Exercise đã bị
 * sửa trên staging cũng không chặn việc này vì không thao tác nào chạm tới nó.
 */
export const buildPriceRefresh = ({ source, target, emptySummary, now }) => {
  if (!source?.prices?.length) {
    throw stagingAiCatalogError("STAGING_AI_CATALOG_SOURCE_REQUIRED");
  }
  const foods = ownedFoods(target);
  const foodIds = new Set(foods.map((food) => id(food._id)));
  const foodIdByLabel = new Map(foods.map((food) => [food.label, id(food._id)]));
  const desired = new Set(source.prices.map((price) => priceIdentity({
    ...price,
    foodId: foodIdByLabel.get(price.foodLabel),
  })));
  const operations = [];
  const summary = emptySummary();
  for (const price of (target.priceObservations || []).filter((row) =>
    row?._stagingAiCatalogRollout)) {
    const managed = price._stagingAiCatalogRollout;
    if (!foodIds.has(id(price.foodId)) ||
      !hasValidMarkerIntegrity(price, "price", priceIdentity(price)) ||
      priceHash(price) !== managed.appliedHash) {
      throw stagingAiCatalogError("STAGING_AI_CATALOG_PRICE_MARKER_DRIFT");
    }
    if (desired.has(priceIdentity(price))) continue;
    operations.push({
      type: "delete_price",
      id: id(price._id),
      expectedHash: managed.appliedHash,
      expectedMarkerHash: markerHash(managed),
    });
    summary.deletePrice += 1;
  }
  planPrices({ source, target, operations, summary, now });
  return { operation: "refresh_prices", operations, summary };
};
