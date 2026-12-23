import "../mealDevice";
import type { CatalogReview } from "@htcoaching/contracts";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { setStringAsync } from "expo-clipboard";
import { router } from "expo-router";
import { Linking, Share } from "react-native";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import Exercise from "../../app/exercise";
import Home from "../../app/index";
import Recipe from "../../app/recipe";
import Recipes from "../../app/recipes";
import { inbox } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";

let mockOffline = false;
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "a".repeat(24), slug: "pho-ga" }),
  router: { push: jest.fn(), navigate: jest.fn() },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

afterEach(() => {
  restoreViewport();
  mockOffline = false;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const id = "a".repeat(24);
const recipe = {
  id, slug: "pho-ga", name: "Phở gà", nameEn: "Chicken pho", area: "Vietnamese", category: "Chicken",
  prepTime: "30 phút", thumbnail: null, instructions: [], ingredients: [], nutrition: null,
  tags: ["Bữa sáng", "Món nước"], saved: false, sourceUrl: "https://example.invalid/pho-ga",
};
const exercise = {
  id, name: "Cable Row", muscleGroup: "Back", imageUrl: null, videoUrl: null, technicalDifficultyRating: 2,
  description: "", instructions: [],
};
const empty = { items: [], total: 0, limit: 20, page: 1 };
const time = "2026-12-19T08:15:00.000Z";
const review = {
  id, displayName: "An", rating: 4, comment: "Dễ hiểu", isOwner: true, createdAt: time, updatedAt: time,
};
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const fill = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);

it.each(screenWidths)("hai thư viện ở Hôm nay vẫn mở khi tổng quan bị lỗi, rộng %i", async width => {
  setViewport(width);
  await renderTracking(<Home />, path => path.startsWith("/notifications") ? ok(inbox)
    : fail(403, "TODAY_ENTITLEMENT_REQUIRED", "Bạn chưa có gói huấn luyện."));
  expect(await screen.findByText("Bạn chưa có gói huấn luyện.")).toBeVisible();
  expect(screen.getByLabelText("Hệ thống bài tập")).toHaveStyle({ flexGrow: 1, minHeight: 48 });
  await press("Hệ thống bài tập");
  await press("Công thức nấu ăn");
  expect(router.navigate).toHaveBeenNthCalledWith(1, "/exercises");
  expect(router.navigate).toHaveBeenNthCalledWith(2, "/recipes");
});

it("đổi danh sách về trang đầu, lọc món đã lưu theo quốc gia không dấu và phân trang", async () => {
  const seen: string[] = [];
  await renderTracking(<Recipes />, path => {
    seen.push(path);
    if (path === "/recipes/filters") return ok({ areas: ["Vietnamese", "Portuguese"], categories: ["Chicken"] });
    if (!path.startsWith("/recipe-bookmarks?")) return ok(empty);
    const params = new URLSearchParams(path.split("?")[1]);
    if (!params.has("area")) return ok(empty);
    const page = Number(params.get("page"));
    return ok({ ...empty, page, total: 21, items: [{ id, name: page === 1 ? "Cá nướng" : "Súp cá" }] });
  });
  expect(await screen.findByText("Chưa tìm thấy công thức phù hợp.")).toBeVisible();
  await press("Đã lưu");
  expect(await screen.findByText("Bạn chưa lưu công thức nào.")).toBeVisible();
  await press("Bộ lọc");
  await fill("Tìm quốc gia", "bo dao");
  expect(screen.queryByLabelText("Việt Nam")).toBeNull();
  await press("Bồ Đào Nha");
  await press("Áp dụng bộ lọc");
  expect(await screen.findByText("Cá nướng")).toBeVisible();
  await press("Trang sau");
  expect(await screen.findByText("Súp cá")).toBeVisible();
  expect(seen.at(-1)).toMatch(/recipe-bookmarks\?.*area=Portuguese.*page=2/);
  await press("Tất cả công thức");
  expect(await screen.findByText("Chưa tìm thấy công thức phù hợp.")).toBeVisible();
  await waitFor(() => expect(screen.getByLabelText("Tìm")).toBeEnabled());
  expect(seen.at(-1)).toMatch(/^\/recipes\?page=1/);
});

it("lưu và bỏ lưu đúng món, thử lại sau lỗi và chặn gửi lặp khi đang chờ", async () => {
  const delayed = pending<Response>();
  const writes: string[] = [];
  await renderTracking(<Recipe />, (path, method) => {
    if (path === "/recipes/pho-ga?view=member") return ok(recipe);
    if (path !== "/recipe-bookmarks/" + id) throw new Error("Sai đường dẫn");
    writes.push(method);
    if (writes.length === 1) return fail(503, "UNAVAILABLE", "Hãy lưu lại sau.");
    if (writes.length === 2) return delayed.promise;
    return ok({ saved: false });
  });
  await press("Lưu công thức");
  expect(await screen.findByText("Hãy lưu lại sau.")).toBeVisible();
  await press("Lưu công thức");
  await press("Lưu công thức");
  expect(writes).toEqual(["PUT", "PUT"]);
  delayed.resolve(ok({ saved: true }));
  await waitFor(() => expect(screen.getByLabelText("Bỏ lưu công thức")).toBeEnabled());
  await press("Bỏ lưu công thức");
  expect(await screen.findByLabelText("Lưu công thức")).toBeVisible();
  expect(writes).toEqual(["PUT", "PUT", "DELETE"]);
});

it("hiện thẻ, chia sẻ liên kết chuẩn và thử mở lại nguồn gốc", async () => {
  const share = jest.spyOn(Share, "share").mockRejectedValueOnce(new Error())
    .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  const go = jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
  await renderTracking(<Recipe />, () => ok(recipe));
  expect(await screen.findByText("Bữa sáng · Món nước")).toBeVisible();
  await press("Chia sẻ liên kết");
  await press("Thử chia sẻ lại");
  expect(share).toHaveBeenLastCalledWith({ message: "https://htcoachingweb.io.vn/cong-thuc-nau-an/pho-ga/" });
  await press("Xem nguồn công thức");
  await press("Thử mở lại nguồn");
  expect(go).toHaveBeenLastCalledWith(recipe.sourceUrl);
});

it("sao chép đúng liên kết công khai khi thử lại, chặn hai lần chạm liên tiếp", async () => {
  const delayed = pending<boolean>();
  const copy = jest.mocked(setStringAsync).mockResolvedValueOnce(false).mockReturnValueOnce(delayed.promise);
  await renderTracking(<Recipe />, () => ok(recipe));
  await press("Sao chép liên kết");
  expect(await screen.findByText(/Chưa sao chép được/)).toBeVisible();
  await press("Sao chép liên kết");
  await press("Sao chép liên kết");
  expect(copy).toHaveBeenCalledTimes(2);
  expect(copy).toHaveBeenLastCalledWith("https://htcoachingweb.io.vn/cong-thuc-nau-an/pho-ga/");
  delayed.resolve(true);
  expect(await screen.findByText("Đã sao chép liên kết.")).toBeVisible();
});

it("chọn bước tập, hiển thị tiến độ và điền bài từ màn chi tiết", async () => {
  await renderTracking(<Exercise />, () => ok({
    ...exercise, videoUrl: "https://res.cloudinary.com/demo/test.mp4",
    instructions: [{ title: "Tư thế", description: "Ngồi thẳng" }, { title: "Kéo cáp", description: "Kéo đều" }],
  }));
  expect(await screen.findByText("Ngồi thẳng")).toBeVisible();
  await press("Bước 2, Kéo cáp");
  expect(screen.getByText("Bước 2 / 2: Kéo cáp")).toBeVisible();
  expect(screen.getByText("Kéo đều")).toBeVisible();
  await press("Thêm vào lịch tập PDF");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/workout-planner", params: { exerciseId: id } });
});

it("hiện điểm đánh giá ngay khi mở bài tập, ẩn ô điểm nếu không tải được", async () => {
  let failed = false;
  const screenReads = (path: string) => !path.includes("/reviews?") ? ok(exercise)
    : failed ? fail(503, "UNAVAILABLE", "Tạm chưa tải được đánh giá.")
      : ok({ ...empty, limit: 10, items: [], total: 26, averageRating: 4.8, myReview: null });
  const first = await renderTracking(<Exercise />, screenReads);
  expect(await screen.findByText("4,8 từ 26 người")).toBeVisible();
  expect(first.mock.calls.filter(([url]) => String(url).includes("/reviews?"))).toHaveLength(1);
  await screen.unmount();

  failed = true;
  await renderTracking(<Exercise />, screenReads);
  expect(await screen.findByText("Cable Row")).toBeVisible();
  await waitFor(() => expect(screen.queryByText("Đánh giá")).toBeNull());
  expect(screen.getByLabelText("Xem và viết đánh giá")).toBeEnabled();
});

it("tải lại đúng trang đánh giá, giữ nhận xét đang viết khi đổi trang", async () => {
  await renderTracking(<Recipe />, path => {
    if (!path.includes("/reviews?")) return ok(recipe);
    const page = Number(new URLSearchParams(path.split("?")[1]).get("page"));
    return ok({ page, limit: 10, total: 11, averageRating: 4, myReview: null,
      items: [{ ...review, isOwner: false, comment: "Nhận xét trang " + page }] });
  });
  await press("Xem và viết đánh giá");
  expect(await screen.findByText("Nhận xét trang 1")).toBeVisible();
  await fill("Nhận xét (không bắt buộc)", "Đang viết");
  await press("Trang sau");
  expect(await screen.findByText("Nhận xét trang 2")).toBeVisible();
  expect(screen.getByLabelText("Nhận xét (không bắt buộc)")).toHaveDisplayValue("Đang viết");
  expect(screen.getByLabelText("Trang sau")).toBeDisabled();
  expect(screen.queryByLabelText("Gỡ đánh giá")).toBeNull();
});

it("mất mạng vẫn đọc món, khóa thao tác lưu, mở nguồn và gửi đánh giá", async () => {
  mockOffline = true;
  const send = await renderTracking(<Recipe />, path => path.includes("/reviews?")
    ? ok({ ...empty, myReview: null, averageRating: 0 }) : ok(recipe));
  await press("Xem và viết đánh giá");
  await press("4 sao");
  for (const action of ["Lưu công thức", "Xem nguồn công thức", "Gửi đánh giá"]) {
    expect(screen.getByLabelText(action)).toBeDisabled();
  }
  expect(screen.getByText("Phở gà")).toBeVisible();
  expect(send.mock.calls.filter(([, init]) => ["PUT", "DELETE"].includes(init.method))).toHaveLength(0);
});

it.each([
  { target: "recipes", Screen: Recipe, item: recipe, early: 0 },
  { target: "exercises", Screen: Exercise, item: exercise, early: 1 },
])("$target tải $early lượt đánh giá lúc vào, cho gửi, sửa và xác nhận gỡ đánh giá của tôi", async ({ target, Screen, item, early }) => {
  const path = "/" + target + "/" + id + "/reviews";
  const changes: unknown[] = [];
  let reads = 0;
  let own: CatalogReview | null = null;
  const first = pending<Response>();
  await renderTracking(<Screen />, (url, method, body) => {
    if (!url.includes("/reviews")) return ok(item);
    if (url === path + "?page=1&limit=10") {
      reads++;
      if (reads === 1) return fail(503, "UNAVAILABLE", "Tạm chưa tải được đánh giá.");
      return ok({ items: own ? [own] : [], total: own ? 1 : 0, page: 1, limit: 10,
        averageRating: own?.rating ?? 0, myReview: own });
    }
    if (url !== path + "/me") throw new Error("Sai đường dẫn đánh giá");
    changes.push([method, body]);
    if (method === "DELETE") {
      own = null;
      return ok({ removed: true });
    }
    own = { ...review, ...body };
    return changes.length === 1 ? first.promise : ok(own);
  });
  expect(await screen.findByText(item.name)).toBeVisible();
  await waitFor(() => expect(reads).toBe(early));
  await press("Xem và viết đánh giá");
  expect(await screen.findByText("Tạm chưa tải được đánh giá.")).toBeVisible();
  await press("Thử lại");
  expect(await screen.findByText("Chưa có đánh giá nào.")).toBeVisible();
  expect(screen.getByLabelText("Gửi đánh giá")).toBeDisabled();
  await press("4 sao");
  await fill("Nhận xét (không bắt buộc)", "  Dễ hiểu  ");
  await press("Gửi đánh giá");
  await press("Gửi đánh giá");
  expect(changes).toEqual([["PUT", { rating: 4, comment: "Dễ hiểu" }]]);
  first.resolve(ok(review));
  expect(await screen.findByText("4/5, 1 đánh giá")).toBeVisible();
  await press("5 sao");
  await press("Cập nhật đánh giá");
  expect(await screen.findByText("5/5, 1 đánh giá")).toBeVisible();
  await press("Gỡ đánh giá");
  await press("Giữ đánh giá");
  expect(changes).toHaveLength(2);
  await press("Gỡ đánh giá");
  await press("Xác nhận gỡ đánh giá");
  expect(await screen.findByText("Đã gỡ đánh giá.")).toBeVisible();
  expect(await screen.findByText("Chưa có đánh giá nào.")).toBeVisible();
  expect(changes.slice(1)).toEqual([["PUT", { rating: 5, comment: "Dễ hiểu" }], ["DELETE", {}]]);
});
