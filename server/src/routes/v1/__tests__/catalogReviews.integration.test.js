import { describe, expect, it } from "vitest";
import { catalogReviewRemovalResponse, catalogReviewResponse, catalogReviewsResponse } from "@htcoaching/contracts";
import Exercise from "../../../models/Exercise.js";
import Recipe from "../../../models/Recipe.js";
import User from "../../../models/User.js";
import { customerFixture, data } from "./customerFixture.js";

describe("Đánh giá cộng đồng trên app", () => {
  const f = customerFixture();
  const exercise = () => Exercise.create({ name: "Squat", muscleGroup: "Legs" });
  const recipe = () => Recipe.create({ name: "Phở gà", slug: "pho-ga", category: "Món nước", isPublished: true });

  it.each([
    ["exercises", exercise],
    ["recipes", recipe],
  ])("%s hiển thị, cập nhật và gỡ đúng đánh giá cá nhân", async (kind, createItem) => {
    const item = await createItem();
    const path = "/" + kind + "/" + item.id + "/reviews";
    const own = path + "/me";
    const trainer = await f.signIn(f.trainer);
    const list = async (send, query = "") => data(await send("get", path + query), catalogReviewsResponse);
    expect(await list(f.send)).toMatchObject({ items: [], total: 0, myReview: null, averageRating: 0 });
    const saved = data(await f.send("put", own).send({ rating: 3, comment: "  Dễ hiểu  " }), catalogReviewResponse);
    expect(saved).toMatchObject({ rating: 3, comment: "Dễ hiểu", isOwner: true });
    expect(data(await f.send("put", own).send({ rating: 5 }), catalogReviewResponse))
      .toMatchObject({ id: saved.id, rating: 5, comment: "" });
    await User.updateOne({ _id: f.trainer.id }, { name: "Liên hệ 0900000000" });
    data(await trainer("put", own).send({ rating: 4, comment: "Tốt" }), catalogReviewResponse);
    const page = await list(f.send, "?page=1&limit=1");
    expect(page).toMatchObject({ total: 2, averageRating: 4.5, myReview: { id: saved.id, rating: 5 } });
    expect(page.items).toHaveLength(1);
    const next = await list(f.send, "?page=2&limit=1");
    expect([...page.items, ...next.items]).toContainEqual(expect.objectContaining({
      displayName: "Thành viên HTCOACHING", comment: "Tốt", isOwner: false,
    }));
    expect(data(await f.send("delete", own), catalogReviewRemovalResponse)).toEqual({ removed: true });
    expect(await list(f.send)).toMatchObject({ myReview: null, total: 1, items: [{ rating: 4, isOwner: false }] });
    expect((await list(trainer)).myReview.rating).toBe(4);
  });

  it("trả thông báo tiếng Việt khi công thức dừng công bố", async () => {
    const item = await recipe();
    await Recipe.updateOne({ _id: item.id }, { isPublished: false });
    const path = "/recipes/" + item.id + "/reviews";
    const result = await f.send("get", path);
    expect(result.status).toBe(404);
    expect(result.body.code).toBe("RECIPE_NOT_AVAILABLE");
    expect((await f.send("put", path + "/me").send({ rating: 5 })).status).toBe(404);
  });
});
