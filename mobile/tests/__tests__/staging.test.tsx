import "../mealDevice";
import { QueryClient } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react-native";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Dimensions, Linking, RefreshControl } from "react-native";
import { publicWorkouts } from "../../src/staging/exercises";
import { publicRecipes } from "../../src/staging/recipes";
import { ok, response } from "../fixtures";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], isLoaded: () => true }));
jest.mock("react-native-nitro-google-signin", () => {
  throw new Error("Expo Go không có SDK Google native.");
});
jest.setTimeout(120_000);

const original = { window: Dimensions.get("window"), screen: Dimensions.get("screen") };
const request = jest.spyOn(global, "fetch");
const exercise = {
  _id: "a".repeat(24), name: "Dumbbell Bench Press", muscleGroup: "Chest", technicalDifficultyRating: 3,
  description: "Đẩy tạ đơn", imageUrl: "https://static.exercisedb.dev/media/bench.gif",
  instructions: [{ title: "Chuẩn bị", description: "Nằm trên ghế" }, { title: "Đẩy", description: "Duỗi tay" }],
};
const meal = {
  _id: "b".repeat(24), slug: "pho-ga", name: "Phở gà", category: "Chicken", area: "Vietnamese",
  ingredients: [{ name: "Gà", measure: "100 g" }], instructions: ["Nấu nước dùng"],
  nutrition: { status: "available", values: { calories: 230, protein: 15, carb: 20, fat: 10, sugars: 1, salt: 2 } },
};
function page(data: unknown[], limit: string | number = "500", current = 1, total = data.length) {
  return response(200, { success: true, data, pagination: { page: String(current), limit, total } });
}

beforeEach(() => {
  request.mockImplementation(async input => {
    const { pathname } = new URL(String(input));
    switch (pathname) {
      case "/api/exercises": return page([exercise]);
      case "/api/exercises/" + exercise._id: return ok(exercise);
      case "/api/recipes": return page([meal], 20);
      case "/api/recipes/detail/pho-ga": return ok(meal);
      case "/api/recipes/areas": return ok(["Vietnamese"]);
      case "/api/recipes/categories": return ok(["Chicken"]);
      default: return response(404, {});
    }
  });
});
afterEach(() => {
  Dimensions.set(original);
  for (const [input, init] of request.mock.calls) {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://htcoachingweb-staging.onrender.com");
    expect(url.pathname).toMatch(/^\/api\/(exercises|recipes)(\/|$)/);
    expect(init).toMatchObject({ method: "GET", credentials: "omit", redirect: "error" });
    expect(init?.headers).toEqual({ Accept: "application/json" });
  }
});
afterAll(() => request.mockRestore());

async function openApp() {
  await renderRouter({
    _layout: jest.requireActual("../../staging/_layout").default,
    index: jest.requireActual("../../staging/index").default,
    exercises: jest.requireActual("../../staging/exercises").default,
    exercise: jest.requireActual("../../staging/exercise").default,
    recipes: jest.requireActual("../../staging/recipes").default,
    recipe: jest.requireActual("../../staging/recipe").default,
    account: jest.requireActual("../../staging/account").default,
    "workout-planner": jest.requireActual("../../staging/workout-planner").default,
    tdee: jest.requireActual("../../staging/tdee").default,
  });
}
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

it.each([360, 420, 1280])("tab Tài khoản chỉ mở web staging khi được bấm trên màn hình rộng %i", async width => {
  Dimensions.set({ window: { ...original.window, width }, screen: { ...original.screen, width } });
  const open = jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
  try {
    await openApp();
    await screen.findByText("1 bài tập");
    await screen.findByText("1 công thức");
    const calls = request.mock.calls.length;
    for (const label of ["Trang chủ", "Bài tập", "Công thức", "Tài khoản"]) {
      expect(screen.getByLabelText(label)).toBeVisible();
    }
    await press("Tài khoản");
    expect(await screen.findByText("Chế độ khách trên Expo Go")).toBeVisible();
    expect(open).not.toHaveBeenCalled();
    await press("Mở tài khoản trên web");
    const error = "Chưa mở được trình duyệt. Hãy thử lại.";
    expect(await screen.findByText(error)).toBeVisible();
    await press("Mở tài khoản trên web");
    expect(screen.queryByText(error)).toBeNull();
    const url = "https://staging--htcoachingweb.netlify.app/account";
    expect(open.mock.calls).toEqual([[url], [url]]);
    expect(request).toHaveBeenCalledTimes(calls);
    await press("Trang chủ");
    expect(await screen.findByText("1 bài tập")).toBeVisible();
  } finally {
    open.mockRestore();
  }
});

it.each([360, 420, 1280])("mở hai thư viện công khai và công cụ trên màn hình rộng %i", async width => {
  Dimensions.set({ window: { ...original.window, width }, screen: { ...original.screen, width } });
  await openApp();
  expect(await screen.findByText("1 bài tập")).toBeVisible();
  expect(await screen.findByText("1 công thức")).toBeVisible();
  expect(screen.queryByLabelText("Tiến trình cơ thể")).toBeNull();
  expect(screen.queryByLabelText("Nhật ký & thói quen")).toBeNull();
  await press("Hệ thống bài tập");
  expect(screen.queryByLabelText("Góp ý bài tập")).toBeNull();
  await press("Xem bài Dumbbell Bench Press");
  await press("Bước 2, Đẩy");
  expect(await screen.findByText("Duỗi tay")).toBeVisible();
  expect(screen.queryByLabelText("Xem và viết đánh giá")).toBeNull();
  const image = screen.getByLabelText("Minh họa " + exercise.name);
  await fireEvent(image, "error", { error: "offline" });
  expect(screen.queryByLabelText("Minh họa " + exercise.name)).toBeNull();
  await press("Thêm vào lịch tập PDF");
  expect(await screen.findByLabelText("Tên bài tập")).toHaveDisplayValue(exercise.name);
  await press("Thêm vào lịch");
  expect(await screen.findByText("1 buổi · 1 bài tập")).toBeVisible();
  await press("Trang chủ");
  await press("Công thức nấu ăn");
  expect(screen.queryByLabelText("Đã lưu")).toBeNull();
  await press("Bộ lọc");
  await press("Việt Nam");
  await press("Áp dụng bộ lọc");
  await press("Xem công thức Phở gà");
  expect(request.mock.calls.some(([url]) => String(url).includes("area=Vietnamese"))).toBe(true);
  expect(await screen.findByText("Gà · 100 g")).toBeVisible();
  expect(screen.getByText("Đường 1 g · Muối 2 g")).toBeVisible();
  expect(screen.queryByLabelText("Lưu công thức")).toBeNull();
  expect(screen.queryByLabelText("Xem và viết đánh giá")).toBeNull();
  await press("Tính nhu cầu năng lượng (TDEE)");
  await press("Tự nhập dinh dưỡng");
  await fireEvent.changeText(await screen.findByLabelText("Đạm (g)"), "100");
  expect(await screen.findByText("400 kcal")).toBeVisible();
  expect(screen.queryByLabelText("Dùng cho thực đơn")).toBeNull();
});

it("kéo để tải lại cả chỉ mục khi danh sách thay đổi và thử lại khi mất mạng", async () => {
  await openApp();
  await press("Hệ thống bài tập");
  await screen.findByText(exercise.name);
  request.mockRejectedValueOnce(new TypeError("offline"));
  const refresh = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await refresh.latestRef.props.onRefresh?.(); });
  expect(await screen.findByText("Đang mất mạng. Bạn đang xem dữ liệu đã tải.")).toBeVisible();
  request.mockResolvedValueOnce(page([{ ...exercise, name: "Dumbbell Row" }]));
  await press("Thử lại");
  await waitFor(() => expect(screen.getByText("Dumbbell Row")).toBeVisible());
  expect(screen.queryByText(exercise.name)).toBeNull();
});

it("tìm không dấu và lọc trên mọi trang của API web, dùng chung chỉ mục giữa các lần tìm", async () => {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const workouts = publicWorkouts(cache);
  try {
    const squat = { ...exercise, name: "Squat", _id: "c".repeat(24), muscleGroup: "Legs", description: "" };
    request.mockResolvedValueOnce(page([squat], "1", 1, 2)).mockResolvedValueOnce(page([exercise], "1", 2, 2));
    const results = await workouts.exercises(1, { search: "day ta don", equipment: "dumbbell", technicalDifficultyRating: "3" });
    expect(results.items.map(item => item.name)).toEqual([exercise.name]);
    expect((await workouts.exercises(1, { muscleGroup: "Chân" })).items[0]?.name).toBe("Squat");
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    cache.clear();
  }
});

it("chỉ hiện công thức đúng slug đã công khai và nhận biết dữ liệu thiếu", async () => {
  await expect(publicRecipes.recipes({}, 1, true)).rejects.toMatchObject({ status: 401 });
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(ok({ ...meal, isPublished: false }));
  await expect(publicRecipes.recipe(meal.slug)).rejects.toMatchObject({ status: 404 });
  request.mockResolvedValueOnce(ok({ ...meal, slug: "khac" }));
  await expect(publicRecipes.recipe(meal.slug)).rejects.toMatchObject({ status: 404 });
  request.mockResolvedValueOnce(page([meal], "0"));
  await expect(publicRecipes.recipes({}, 1)).rejects.toMatchObject({ status: 502 });
  request.mockResolvedValueOnce(ok({ ...meal, nutrition: { status: "pending" } }));
  expect((await publicRecipes.recipe(meal.slug)).nutrition).toBeNull();
});

it("thử lại với danh sách mới nếu hai trang trả trùng bài trong lúc cập nhật", async () => {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const workouts = publicWorkouts(cache);
  try {
    request.mockResolvedValueOnce(page([exercise], "1", 1, 2)).mockResolvedValueOnce(page([exercise], "1", 2, 2));
    await expect(workouts.exercises(1, {})).rejects.toMatchObject({ status: 409 });
    expect((await workouts.exercises(1, {})).total).toBe(1);
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    cache.clear();
  }
});
