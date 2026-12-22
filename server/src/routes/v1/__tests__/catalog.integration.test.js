import { afterEach, describe, expect, it, vi } from "vitest";
import {
  exerciseListResponse,
  exerciseSuggestionResponse, mealRecipesResponse, recipeBookmarkResponse, recipeDetailResponse,
} from "@htcoaching/contracts";
import { exerciseSuggestionLimiter } from "../../../middlewares/rateLimit.js";
import Exercise from "../../../models/Exercise.js";
import ExerciseSuggestion from "../../../models/ExerciseSuggestion.js";
import Recipe from "../../../models/Recipe.js";
import User from "../../../models/User.js";
import { getBookmarkedRecipes } from "../../../controllers/recipe.controller.js";
import { customerFixture, data } from "./customerFixture.js";

describe("Thư viện bài tập và công thức nấu ăn", () => {
  const f = customerFixture();
  afterEach(() => exerciseSuggestionLimiter.resetKey("127.0.0.1"));
  const recipe = () => Recipe.create({
    name: "Phở gà", nameEn: "Chicken noodles", slug: "pho-ga", isPublished: true,
    category: "Món nước", area: "Vietnamese", sourceUrl: "https://example.org/pho",
  });
  const exercise = () => Exercise.create({
    name: "Dumbbell Press", muscleGroup: "Chest", description: "  Nằm trên ghế  ",
  });

  it("kiểm tra chính sách đầu vào và phiên app của cả mười thao tác", async () => {
    const id = f.user.id;
    await f.checkRoutes([
      ["get", "/recipe-bookmarks"], ["put", "/recipe-bookmarks/" + id], ["delete", "/recipe-bookmarks/" + id],
      ["post", "/exercise-suggestions"],
      ...["exercises", "recipes"].flatMap(kind => {
        const path = "/" + kind + "/" + id + "/reviews";
        return [["get", path], ["put", path + "/me"], ["delete", path + "/me"]];
      }),
    ]);
  });

  it("đồng bộ dấu lưu với web, lọc và đếm riêng những món đang công bố", async () => {
    await f.endCoaching();
    const item = await recipe();
    const hidden = await Recipe.create({ name: "Thử", slug: "thu", category: "Món nước" });
    await User.updateOne({ _id: f.user.id }, { savedRecipes: [hidden._id] });
    const root = "/recipe-bookmarks";
    const path = root + "/" + item.id;
    const detail = "/recipes/pho-ga";
    expect(data(await f.send("get", detail), recipeDetailResponse)).not.toHaveProperty("saved");
    const read = async () => data(await f.send("get", detail + "?view=member"), recipeDetailResponse);
    expect(await read()).toMatchObject({ saved: false, sourceUrl: item.sourceUrl });
    const save = () => f.send("put", path);
    for (const result of await Promise.all([save(), save()])) {
      expect(data(result, recipeBookmarkResponse).saved).toBe(true);
    }
    expect((await read()).saved).toBe(true);
    const web = { json: vi.fn() };
    await getBookmarkedRecipes({ user: f.user }, web);
    expect(web.json).toHaveBeenCalledWith({ success: true, data: [expect.objectContaining({ slug: "pho-ga" })] });
    const page = data(await f.send("get", root).query({
      category: "Món nước", search: "Chicken", area: "Việt Nam", page: "1", limit: "1",
    }), mealRecipesResponse);
    expect(page).toMatchObject({ total: 1, items: [{ id: item.id, details: { slug: "pho-ga" } }] });
    const trainer = await f.signIn(f.trainer);
    expect(data(await trainer("get", root), mealRecipesResponse).total).toBe(0);
    for (let i = 0; i < 2; i++) expect(data(await f.send("delete", path), recipeBookmarkResponse).saved).toBe(false);
    expect(data(await f.send("get", root), mealRecipesResponse).total).toBe(0);
  });

  it("trả cùng xác nhận khi app gửi lại góp ý và chỉ tạo một bản chờ duyệt", async () => {
    for (const name of ["  Goblet Squat  ", "GOBLET   squat"]) {
      const response = await f.send("post", "/exercise-suggestions").send({ name });
      expect(data(response, exerciseSuggestionResponse, 201)).toEqual({ received: true });
    }
    expect(await ExerciseSuggestion.countDocuments({ suggestedBy: f.user.id })).toBe(1);
  });

  it("chỉ hiện mô tả thu gọn khi app yêu cầu và gửi góp ý vào danh sách duyệt của web", async () => {
    await exercise();
    const list = async suffix => data(await f.send("get", "/exercises" + suffix), exerciseListResponse);
    expect((await list("")).items[0]).not.toHaveProperty("preview");
    expect((await list("?view=library")).items[0].preview).toBe("Nằm trên ghế");
    const response = await f.send("post", "/exercise-suggestions").send({ name: "  Goblet Squat  " });
    expect(data(response, exerciseSuggestionResponse, 201)).toEqual({ received: true });
    expect(await ExerciseSuggestion.findOne({ suggestedBy: f.user.id }).lean()).toMatchObject({
      name: "Goblet Squat", description: "Goblet Squat", status: "pending",
    });
  });
});
