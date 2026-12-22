import {
  mealRecipesResponse, recipeCatalogQuery, recipeDetailResponse, recipeFiltersResponse,
  recipeParams, recipeSourceUrl, recipeSummary,
} from "@htcoaching/contracts";
import { ApiError, check } from "../api/client";
import type { CatalogAccess } from "../ui/CatalogAccess";
import { getPublic, invalidData, pagination, record, result, rows } from "./publicApi";

function summary(item: Record<string, unknown>) {
  const image = recipeSummary.shape.thumbnail.safeParse(item.thumbnail);
  return {
    slug: item.slug, category: item.category ?? "", area: item.area ?? "",
    prepTime: item.prepTime ?? "", thumbnail: image.success ? image.data : null,
  };
}

function nutrients(value: unknown) {
  if (!value) return null;
  const nutrition = record(value);
  if (nutrition.status !== "available") return null;
  return {
    ...record(nutrition.values),
    additional: rows(nutrition.additional ?? []).map(({ label, unit, value }) => ({ label, unit, value })),
  };
}

export const publicRecipes: CatalogAccess["nutrition"] = {
  async filters() {
    const [areas, categories] = await Promise.all([getPublic("recipes/areas"), getPublic("recipes/categories")]);
    return result(recipeFiltersResponse, { areas: areas.data, categories: categories.data });
  },
  async recipes(filters, page, saved) {
    if (saved) throw new ApiError("Công thức đã lưu cần tài khoản.", 401);
    const input = check(recipeCatalogQuery.safeParse({ ...filters, page: String(page), limit: "20" }));
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(input)) if (value) params.set(key, value);
    const body = await getPublic("recipes", params);
    const info = pagination(body);
    const items = rows(body.data).map(item => ({ id: item._id, name: item.name, details: summary(item) }));
    if (info.page !== page || items.length > info.limit || items.length > info.total) throw invalidData();
    return result(mealRecipesResponse, { ...info, items });
  },
  async recipe(slug) {
    check(recipeParams.safeParse({ slug }));
    const item = record((await getPublic(`recipes/detail/${slug}`)).data);
    if (item.slug !== slug || item.isPublished === false) throw new ApiError("Không tìm thấy công thức.", 404);
    const source = recipeSourceUrl.safeParse(item.sourceUrl);
    return result(recipeDetailResponse, {
      ...summary(item), id: item._id, name: item.name, nameEn: item.nameEn ?? "",
      ingredients: rows(item.ingredients ?? []).map(({ name, measure }) => ({ name, measure: measure ?? "" })),
      instructions: item.instructions ?? [], tags: item.tags ?? [], nutrition: nutrients(item.nutrition),
      sourceUrl: source.success ? source.data : null,
    });
  },
};
