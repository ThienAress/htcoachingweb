import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";
import Builder from "../../app/meal-builder";
import Plans from "../../app/meal-plans";
import Recipe from "../../app/recipe";
import Recipes from "../../app/recipes";
import Saved from "../../app/saved-plan";
import Tdee from "../../app/tdee";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "a".repeat(24), slug: "pho" }),
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => {
  restoreViewport();
  jest.clearAllMocks();
});
const id = "a".repeat(24);
const empty = { items: [], page: 1, limit: 20, total: 0 };
const totals = { protein: 10, carb: 10, fat: 5, calories: 125 };
const food = { foodId: id, label: "Gà", amountGrams: 100, nutrition: totals };
const meal = { key: "sang", name: "Sáng", foods: [food], totals };
const plan = { id, title: "Thứ hai", totals, target: null, meals: [meal] };
const usage = { serviceKey: "meal_plan", tier: "user", remaining: 1, limit: 1, resetAt: null };
const prefs = {
  reviewedAt: "2026-12-10T00:00:00.000Z", allergyStatus: "none_known", otherAllergenText: "",
  allergens: [], budgetVndPerDay: null,
};
const settings = { preferences: prefs, usage, canSave: true };
const unconfirmed = { ...settings, preferences: { ...prefs, allergyStatus: null, reviewedAt: null } };
const details = {
  slug: "pho", area: "Việt Nam", category: "Chicken", prepTime: "20 phút", thumbnail: "https://res.cloudinary.com/demo/pho",
};
const recipe = {
  ...details, id, name: "Phở", nameEn: "Pho", tags: [], ingredients: [], instructions: [], nutrition: null,
};
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const fill = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);

it.each([
  { Screen: Plans, loading: "Đang tải danh sách…", result: empty, text: "Bạn chưa lưu thực đơn nào." },
  { Screen: Saved, loading: "Đang tải thực đơn…", result: { ...plan, meals: [] }, text: "Thực đơn này chưa có bữa ăn." },
  { Screen: Builder, loading: "Đang tải điều kiện ăn…", result: unconfirmed, text: "Bạn có dị ứng thực phẩm không?" },
  { Screen: Recipes, loading: "Đang tải danh sách…", result: empty, text: "Chưa tìm thấy công thức phù hợp." },
  { Screen: Recipe, loading: "Đang tải công thức…", result: recipe, text: "Chưa có thông tin dinh dưỡng cho công thức này." },
])("chờ, lỗi và thử lại · $text", async ({ Screen, loading, result, text }) => {
  const first = pending<Response>();
  const load = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(result));
  await renderTracking(<Screen />, () => load());
  expect(await screen.findByText(loading)).toBeVisible();
  first.resolve(fail(503, "TEMPORARY", "Vui lòng thử lại."));
  await press("Thử lại");
  expect(await screen.findByText(text)).toBeVisible();
}, 30_000); // Lần đầu hiển thị danh sách khi bộ nhớ đệm Jest trống, như coachMeals.

it("giữ số thập phân khi xoay và thu cửa sổ với chữ lớn", async () => {
  await renderTracking(<Tdee />, () => undefined);
  await fill("Cân nặng (kg)", "70,5");
  for (const width of [...screenWidths].reverse()) {
    await act(async () => setViewport(width, 1.3));
    expect(screen.getByLabelText("Cân nặng (kg)")).toHaveDisplayValue("70,5");
    expect(screen.getByLabelText("Tính nhu cầu năng lượng")).toHaveStyle({
      minWidth: 48, maxWidth: "100%",
    });
  }
});

it.each(screenWidths)("TDEE ngoại tuyến ở %i px, nhập số thập phân, chọn mục tiêu và chuyển sang tạo", async width => {
  setViewport(width);
  const fetch = await renderTracking(<Tdee />, () => undefined);
  await screen.findByLabelText("Tính nhu cầu năng lượng");
  fetch.mockClear();
  await press("Tính nhu cầu năng lượng");
  expect(await screen.findByText("Hãy chọn giới tính và mục tiêu.")).toBeVisible();
  await press("Nam");
  await fill("Tuổi", "30");
  await fill("Chiều cao (cm)", "170");
  await fill("Cân nặng (kg)", "70,5");
  expectKeyboardScroll(screen.getByLabelText("Cân nặng (kg)"));
  await press("Chủ yếu ngồi");
  await press("Dưới 5.000");
  await press("Không tập");
  await press("Giảm mỡ");
  await press("Tính nhu cầu năng lượng");
  expect(await screen.findByLabelText("Mục tiêu 1647 kcal mỗi ngày")).toBeVisible();
  await press("Ít tinh bột (Low-carb)");
  expect(screen.getByLabelText("Ít tinh bột (Low-carb)")).toBeChecked();
  expect(router.push).not.toHaveBeenCalled();
  await press("Dùng cho thực đơn");
  expect(router.push).toHaveBeenCalledWith("/meal-builder");
  await press("Tự nhập dinh dưỡng");
  expect(screen.getByLabelText("Dùng cho thực đơn")).toBeDisabled();
  await fill("Đạm (g)", "100");
  expect(await screen.findByText("400 kcal")).toBeVisible();
  await press("Đặt lại");
  expect(screen.getByLabelText("Dùng cho thực đơn")).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

it("lọc quốc gia và nhóm, tìm món có ảnh, mở chi tiết bằng slug", async () => {
  const seen: string[] = [];
  await renderTracking(<Recipes />, path => {
    seen.push(path);
    if (path === "/recipes/filters") return ok({ areas: ["Việt Nam"], categories: ["Chicken"] });
    return ok({ ...empty, items: [{ id, name: "Phở", details }], total: 1 });
  });
  await fill("Tìm món ăn", "phở");
  await press("Bộ lọc");
  await press("Việt Nam");
  await press("Thịt gà");
  await press("Áp dụng bộ lọc");
  await press("Xem công thức Phở");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/recipe", params: { slug: "pho" } });
  expect(seen.some(path => path.includes("category=Chicken") && path.includes("area=") && path.includes("search="))).toBe(true);
  expect(screen.getByLabelText("Ảnh món ăn").props.cachePolicy).toBe("memory-disk");
});

it("hiện macro cả món, nguyên liệu và hướng dẫn", async () => {
  await renderTracking(<Recipe />, () => ok({
    ...recipe, nutrition: { ...totals, additional: [], sugars: 1, salt: 0.2 },
    ingredients: [{ name: "Ức gà", measure: "100 g" }], instructions: ["Nấu chín"],
  }));
  expect(await screen.findByLabelText("Ức gà · 100 g")).toBeVisible();
  expect(screen.getByLabelText("125 kcal")).toBeVisible();
  expect(screen.getByText("1. Nấu chín")).toBeVisible();
});

it("khóa tạo trước xác nhận, xác nhận lại trước khi lưu dị ứng", async () => {
  const update = jest.fn();
  await renderTracking(<Builder />, (_, method, body) => {
    if (method === "GET") return ok(unconfirmed);
    update(body);
    return ok({ ...settings, preferences: { ...prefs, ...body } });
  });
  await press("Có dị ứng");
  expect(screen.getByLabelText("Lưu và soạn thực đơn")).toBeDisabled();
  await press("Trứng");
  await press("Lưu và soạn thực đơn");
  expect(update).not.toHaveBeenCalled();
  await press("Xác nhận");
  expect(await screen.findByText("Loại trừ · Trứng")).toBeVisible();
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ allergens: ["egg"] }));
});

it("dùng một lượt gợi ý sau xác nhận, khóa gửi đôi và vẫn lưu được khi hết lượt", async () => {
  const generated = pending<Response>();
  const generate = jest.fn().mockReturnValue(generated.promise);
  await renderTracking(<Builder />, (path, method, body) => {
    if (path === "/meal-plan-suggestions") return generate(body);
    if (method === "POST") return ok(plan);
    return ok(settings);
  });
  await fill("Đạm (g)", "150");
  await fill("Tinh bột (g)", "200");
  await fill("Chất béo (g)", "60");
  await press("Gợi ý thực đơn");
  expect(generate).not.toHaveBeenCalled();
  await press("Xác nhận tạo");
  await waitFor(() => expect(screen.getByLabelText("Xác nhận tạo")).toBeDisabled());
  expect(generate).toHaveBeenCalledTimes(1);
  generated.resolve(ok({ usage: { ...usage, remaining: 0 }, totals, meals: [1, 2, 3].map(index => ({
    ...meal, type: "lunch", key: "meal-" + index,
  })) }));
  expect(await screen.findByText(/đã dùng hết lượt/)).toBeVisible();
  expect(screen.getByLabelText("Tạo lại")).toBeDisabled();
  await fill("Tên thực đơn", "Gà");
  await press("Lưu thực đơn");
  await press("Xác nhận lưu");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: "/saved-plan", params: { id } }));
});

it("tự chọn, kiểm khối lượng và giữ mã lệnh khi mất phản hồi lưu", async () => {
  const attempts: Record<string, unknown>[] = [];
  await renderTracking(<Builder />, (path, method, body) => {
    if (path.startsWith("/foods?")) return ok({ ...empty, total: 1, items: [{ id, label: "Gà", nutrients: totals }] });
    if (method === "POST") {
      attempts.push(body);
      if (attempts.length === 1) return Promise.reject(new TypeError("offline"));
      return ok(plan);
    }
    return ok(settings);
  });
  await press("Tự chọn món");
  await press("Thêm món vào bữa 1");
  await press("Gà");
  await fill("Gà (g)", "1001");
  expect(screen.queryByLabelText("Lưu thực đơn")).toBeNull();
  await fill("Gà (g)", "150");
  await fill("Tên thực đơn", "Thứ hai");
  await press("Lưu thực đơn");
  await press("Xác nhận lưu");
  await press("Thử lại");
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[0]).toMatchObject({ meals: [{ foods: [{ foodId: id, amountGrams: 150 }] }] });
});
