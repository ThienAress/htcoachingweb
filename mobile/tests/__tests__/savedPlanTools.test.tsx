import "../mealDevice";
import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import { waitFor } from "@testing-library/react-native";
import { appRoutes } from "../appRoutes";
import { coachMember, customer } from "../coachFixtures";
import { inbox, today } from "../customerFixtures";
import { fail, ok } from "../fixtures";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], isLoaded: () => true }));
jest.mock("expo-constants", () => ({
  __esModule: true,
  ...jest.requireActual("expo-constants"),
  default: {
    ...jest.requireActual("expo-constants").default,
    expoConfig: { version: "0.1.0", extra: { apiUrl: "https://api.example.invalid" } },
  },
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => "r0"),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
jest.mock("../../src/auth/providers", () => ({ googleCredentials: jest.fn() }));
jest.setTimeout(120_000);

const transport = jest.spyOn(global, "fetch");
afterAll(() => transport.mockRestore());
const plans = "/saved-meal-plans";
const foodId = "f".repeat(24);
const mealOf = (label: string, protein: number) => {
  const totals = { protein, carb: 0, fat: 0, calories: protein * 4 };
  return { key: "sang", name: "Bữa sáng", foods: [{ foodId, label, amountGrams: 100, nutrition: totals }], totals };
};
const target = { calories: 1950, protein: 150, carb: 200, fat: 61 };
const first = { id: "1".repeat(24), title: "Ngày nghỉ", target, totals: mealOf("Cơm trắng", 3).totals, meals: [mealOf("Cơm trắng", 3)] };
const settings = {
  preferences: { reviewedAt: "2026-12-10T00:00:00.000Z", allergyStatus: "none_known", otherAllergenText: "", allergens: [], budgetVndPerDay: null },
  usage: { serviceKey: "meal_plan", tier: "user", remaining: 3, limit: 3, resetAt: null }, canSave: true,
};
type Call = { method: string; path: string; body: Record<string, unknown> };
type Answer = (call: Call, next: () => Response) => Response | Promise<Response>;

const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const fill = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);

/** Máy chủ giả giữ một thực đơn. Mỗi lần sửa cấp mã mới như máy chủ thật. */
async function open(answer: Answer = (_call, next) => next()) {
  const { send, fetchImpl } = coachMember(customer);
  const calls: Call[] = [];
  let plan: typeof first | undefined = first;
  let version = 1;
  const change = (patch: Partial<typeof first>) => {
    plan = { ...plan!, ...patch, id: String(++version).repeat(24) };
    return ok(plan);
  };
  fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (path.startsWith("/today/")) return ok(today);
    if (path.startsWith("/notifications")) return ok(inbox);
    if (path === "/meal-plan-preferences/me") return ok(settings);
    if (path.startsWith("/foods?")) return ok({ page: 1, limit: 20, total: 1, items: [{ id: foodId, label: "Ức gà", nutrients: mealOf("", 31).totals }] });
    if (path.startsWith(plans + "?")) return ok({ page: 1, limit: 20, total: plan ? 1 : 0, items: plan ? [{ id: plan.id, title: plan.title }] : [] });
    if (plan && path === plans + "/" + plan.id && (!method || method === "GET")) return ok(plan);
    if (method === "PATCH" || method === "POST") {
      const call = { method, path, body };
      calls.push(call);
      return answer(call, () => {
        if (path === plans + "/" + plan!.id && method === "PATCH") return change({ title: body.title as string });
        if (path === plans + "/" + plan!.id + "/revisions") return change({ target: body.target as typeof target, meals: [mealOf("Ức gà", 31)], totals: mealOf("Ức gà", 31).totals });
        if (path === plans + "/" + plan!.id + "/archive") {
          const { id } = plan!;
          plan = undefined;
          return ok({ id });
        }
        return fail(404, "UNKNOWN", "Yêu cầu ngoài kịch bản.");
      });
    }
    return fail(404, "UNKNOWN", "Yêu cầu ngoài kịch bản.");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  await testRouter.navigate("/meal-plans");
  await press("Thực đơn đã lưu");
  await press("Xem thực đơn Ngày nghỉ");
  expect(await screen.findByText("Cơm trắng")).toBeVisible();
  return calls;
}
const id = (number: number) => String(number).repeat(24);

it("đổi tên rồi sửa món đang có: tên và mục tiêu giữ nguyên, quay lại về danh sách chứ không về màn soạn", async () => {
  const calls = await open();
  await press("Đổi tên thực đơn");
  expect(screen.getByLabelText("Lưu tên")).toBeDisabled();
  await fill("Tên thực đơn", "   ");
  expect(screen.getByLabelText("Lưu tên")).toBeDisabled();
  await fill("Tên thực đơn", " Ngày  tập ");
  await press("Lưu tên");
  expect(await screen.findByLabelText("Đổi tên thực đơn")).toBeVisible();
  expect(screen.getByText("Ngày tập")).toBeVisible();
  expect(calls).toEqual([{ method: "PATCH", path: plans + "/" + id(1), body: { requestId: expect.any(String), title: "Ngày tập" } }]);

  await press("Chỉnh sửa thực đơn");
  expect(await screen.findByText("Đang sửa “Ngày tập”. Muốn thay hết món thì chọn Gợi ý.")).toBeVisible();
  expect(screen.getByLabelText("Cơm trắng (g)")).toHaveDisplayValue("100");
  expect(screen.getByLabelText("Lưu thay đổi")).toBeDisabled();
  await fill("Cơm trắng (g)", "250");
  expect(await screen.findByText("30 kcal, đạm 7,5 g, tinh bột 0 g, béo 0 g")).toBeVisible();
  await press("Bỏ Cơm trắng");
  await press("Thêm món vào bữa sáng");
  await press("Ức gà");
  expect(screen.queryByLabelText("Tên thực đơn")).toBeNull();
  await press("Lưu thay đổi");
  expect(await screen.findByText("Lưu thay đổi vào “Ngày tập”, gồm 1 bữa?")).toBeVisible();
  await press("Xác nhận lưu");
  expect(await screen.findByLabelText("Bỏ lưu")).toBeVisible();
  await waitFor(() => expect(screen.getByText("Ức gà")).toBeVisible());
  expect(screen.queryByText("Cơm trắng")).toBeNull();
  expect(calls[1]).toMatchObject({ method: "POST", path: plans + "/" + id(2) + "/revisions" });
  expect(calls[1]!.body).toEqual({
    requestId: expect.any(String), reviewedAt: settings.preferences.reviewedAt, target,
    meals: [{ key: "meal-1", name: "Bữa sáng", type: "breakfast", foods: [{ foodId, amountGrams: 100 }] }],
  });

  await press("Quay lại");
  await press("Tự soạn");
  expect(await screen.findByText("Soạn thực đơn")).toBeVisible();
  expect(screen.queryByLabelText("Bỏ Ức gà")).toBeNull();
  expect(screen.queryByText(/Đang sửa/)).toBeNull();
});

it("bỏ lưu hỏi lại, mất phản hồi thì gửi lại đúng mã cũ rồi về danh sách trống", async () => {
  let attempt = 0;
  const calls = await open((_call, next) => {
    if (attempt++) return next();
    throw new TypeError("offline");
  });
  await press("Bỏ lưu");
  expect(await screen.findByText("Bỏ lưu “Ngày nghỉ”? Những ngày đã chọn thực đơn này vẫn giữ nguyên.")).toBeVisible();
  await press("Giữ lại");
  expect(calls).toHaveLength(0);
  await press("Bỏ lưu");
  await press("Xác nhận bỏ lưu");
  await waitFor(() => expect(calls).toHaveLength(1));
  await waitFor(() => expect(screen.getByLabelText("Xác nhận bỏ lưu")).toBeEnabled());
  await press("Xác nhận bỏ lưu");
  await press("Thực đơn đã lưu");
  expect(await screen.findByText("Bạn chưa lưu thực đơn nào.")).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
});

it("thực đơn vừa đổi ở nơi khác thì báo rõ và giữ tên đang gõ", async () => {
  const message = "Thực đơn này vừa được sửa hoặc bỏ lưu ở nơi khác. Hãy mở lại danh sách đã lưu.";
  await open(() => fail(409, "SAVED_MEAL_PLAN_VERSION_CONFLICT", message));
  await press("Đổi tên thực đơn");
  await fill("Tên thực đơn", "Ngày tập");
  await press("Lưu tên");
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByLabelText("Tên thực đơn")).toHaveDisplayValue("Ngày tập");
  await press("Hủy");
  expect(await screen.findByText("Ngày nghỉ")).toBeVisible();
});
