import Recipe from "../models/Recipe.js";
import { trackDbQuery } from "../observability/queryTelemetry.js";
import { toPublicRecipeNutrition } from "./recipeNutrition.service.js";

export async function bookmarkedRecipeIds(userId) {
  const User = (await import("../models/User.js")).default;
  const user = await User.findById(userId).select("savedRecipes").lean();
  return user?.savedRecipes ?? [];
}

export async function setRecipeBookmark(userId, recipeId, saved) {
  if (saved && !(await Recipe.exists({ _id: recipeId, isPublished: true }))) return false;
  const User = (await import("../models/User.js")).default;
  const change = saved ? { $addToSet: { savedRecipes: recipeId } } : { $pull: { savedRecipes: recipeId } };
  const result = await User.updateOne({ _id: userId }, change);
  return result.matchedCount === 1;
}

export async function publishedRecipes(options, savedIds) {
  const {
    search = "",
    category,
    area,
    tag,
    source,
    view,
    page: rawPage,
    limit: rawLimit,
  } = options;

  const query = { isPublished: true };
  if (savedIds) query._id = { $in: savedIds };
  const prerenderView = view === "prerender";

  if (search) {
    const safeSearch = search
      .trim()
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { name: { $regex: safeSearch, $options: "i" } },
      { nameEn: { $regex: safeSearch, $options: "i" } },
    ];
  }
  if (category) query.category = String(category).trim().slice(0, 100);
  // Gộp "Việt Nam" và "Vietnamese" khi filter
  if (area) {
    const normalizedArea = String(area).trim().slice(0, 100);
    query.area =
      normalizedArea === "Việt Nam"
        ? { $in: ["Việt Nam", "Vietnamese"] }
        : normalizedArea;
  }
  if (tag) query.tags = String(tag).trim().slice(0, 100);
  if (["mealdb", "ai", "manual"].includes(source)) query.source = source;

  const page = Math.max(parseInt(rawPage, 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(rawLimit, 10) || 12, 1),
    50,
  );
  const skip = (page - 1) * limit;

  // Aggregate: sort Việt Nam lên đầu
  const pipeline = [
    { $match: query },
    {
      $addFields: {
        _vn: {
          $cond: [
            { $in: ["$area", ["Việt Nam", "Vietnamese"]] },
            0,
            1,
          ],
        },
      },
    },
    { $sort: { _vn: 1, createdAt: -1, _id: 1 } },
    { $skip: skip },
    { $limit: limit },
    {
      $project: prerenderView
        ? {
            name: 1,
            nameEn: 1,
            slug: 1,
            category: 1,
            area: 1,
            thumbnail: 1,
            prepTime: 1,
            tags: 1,
            source: 1,
            ingredients: 1,
            instructions: 1,
            nutrition: 1,
            sourceUrl: 1,
            updatedAt: 1,
          }
        : {
            name: 1,
            slug: 1,
            category: 1,
            area: 1,
            thumbnail: 1,
            prepTime: 1,
            tags: 1,
            source: 1,
          },
    },
  ];

  const [recipes, total] = await trackDbQuery("recipe.public.list", () =>
    Promise.all([
      Recipe.aggregate(pipeline),
      Recipe.countDocuments(query),
    ]),
  );

  const publicRecipes = prerenderView
    ? recipes.map((recipe) => ({
        ...recipe,
        nutrition: toPublicRecipeNutrition(recipe.nutrition),
      }))
    : recipes;
  return { data: publicRecipes, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
}

export async function publishedRecipeBySlug(slug) {
  const recipe = await Recipe.findOne({
    slug: String(slug || "").toLowerCase().trim().slice(0, 180),
    isPublished: true,
  }).select("-youtubeUrl").lean();
  if (!recipe) return null;
  return { ...recipe, nutrition: toPublicRecipeNutrition(recipe.nutrition) };
}

export async function recipeCategories() {
  const categories = await Recipe.distinct("category", { isPublished: true });
  return categories.filter(Boolean).sort();
}

export const recipeArea = area => area === "Vietnamese" ? "Việt Nam" : area;

export async function recipeAreas() {
  const areas = await Recipe.distinct("area", { isPublished: true });
  return [...new Set(areas.map(recipeArea))].filter(Boolean).sort((a, b) => {
    if (a === "Việt Nam") return -1;
    if (b === "Việt Nam") return 1;
    return a.localeCompare(b);
  });
}
