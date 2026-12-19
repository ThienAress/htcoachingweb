import "../mealDevice";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { MealScanData, MealScanQuota } from "@htcoaching/contracts";
import Today from "../../app/index";
import { MealScanScreen as Scan } from "../../src/mealScan/MealScanScreen";
import { AuthGate } from "../../src/auth/AuthGate";
import { removeTemporary } from "../../src/meals/pickPhoto";
import { preparePhoto } from "../../src/mealScan/preparePhoto";
import { inbox, member, today } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/mealScan/preparePhoto", () => ({
  preparePhoto: jest.fn(async () => ({ uri: "file:///small.jpg", warnings: ["Ảnh có thể bị mờ."] })),
}));

const credits = {
  serviceKey: "ai_credits" as const, tier: "user", remaining: 10, limit: 20, resetAt: null,
  windows: [{ key: "day", period: "rolling_24_hours", periodLabel: "24 giờ", remaining: 10, limit: 20, resetAt: null }],
};
const quota: MealScanQuota = { creditCost: 2, remainingScans: 5, credits, trial: null };
const range = (estimate: number) => ({ estimate, min: estimate, max: estimate });
const macros = { calories: range(200), fat: range(10), protein: range(15), carb: range(20) };
const analysis: MealScanData = {
  quota: { ...quota, remainingScans: 4, credits: { ...credits, remaining: 8 } },
  result: {
    mealName: "Bún cá", total: macros,
    items: [{ ...macros, id: "item-1", label: "Cá", note: "Ước tính dầu.", portionGrams: range(100) }],
    declaredIngredients: [{ name: "Sốt", grams: 15, includedInTotal: false }],
    imageAssessment: { scenario: "plated_meal", servingsVisible: 1 },
    disclaimer: "Chỉ dùng để tham khảo.", allergyDisclaimer: "Lưu ý dị ứng.",
  },
};

function setup(enabled = true) {
  const { session, fetchImpl } = member();
  jest.mocked(session.checkins.capabilities).mockResolvedValue({
    coachMode: false, customerMode: true, canDelete: false, checkinEnabled: false, mealScanEnabled: enabled,
  });
  const show = (element = <Scan />) => render(<AuthGate session={session}>{element}</AuthGate>);
  return { fetchImpl, show, session };
}

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const consent = "Đồng ý xử lý ảnh và thành phần";
const analyze = "Phân tích ảnh";

afterEach(() => jest.restoreAllMocks());

it.each([false, true])("lối vào trên Hôm nay theo cờ %s, kể cả tài khoản chưa có gói", async enabled => {
  const { show, fetchImpl } = setup(enabled);
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/notifications") ? inbox : {
    ...today, eligibility: { status: "never_coached" }, accessMode: "blocked", capabilities: { canViewSources: false },
  }));
  await show(<Today />);
  await screen.findByText("Bắt đầu hành trình tập luyện của bạn");
  if (enabled) {
    await tap("Quét món ăn");
    expect(router.push).toHaveBeenCalledWith("/meal-scan");
  } else {
    expect(screen.queryByText(/Quét món ăn/i)).toBeNull();
  }
});

it("tải hạn mức, mất mạng, thử lại, hết lượt và cờ bị thu hồi", async () => {
  const { show, fetchImpl } = setup();
  const first = pending<Response>();
  fetchImpl.mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(ok({ ...quota, remainingScans: 0, trial: { ...credits, serviceKey: "meal_scan", remaining: 0 } }))
    .mockResolvedValueOnce(fail(403, "APP_MEAL_SCAN_DISABLED", "Chưa bật quét món ăn."));
  await show();
  expect(await screen.findByText(/Đang kiểm tra hạn mức/)).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa thể kết nối."));
  await tap("Thử lại");
  expect(await screen.findByText(/hết lượt quét thử/)).toBeVisible();
  expect(screen.queryByText("Chụp ảnh")).toBeNull();
  await tap("Kiểm tra lại hạn mức");
  expect(await screen.findByText("Chưa bật quét món ăn.")).toBeVisible();
  expect(screen.queryByText(analyze)).toBeNull();
});

it("chặn ảnh xấu, giữ cảnh báo, khai báo đúng, chấp thuận và chỉ gửi một lần, chỉnh khẩu phần", async () => {
  const { fetchImpl, show } = setup();
  const result = pending<Response>();
  const append = jest.spyOn(FormData.prototype, "append");
  const post = jest.fn(() => result.promise);
  fetchImpl.mockImplementation((url: string, options: RequestInit) => options.method === "POST" ? post() : ok(quota));
  jest.mocked(preparePhoto).mockRejectedValueOnce(new Error("invalid pixels"));
  await show();
  await tap("Chụp ảnh");
  expect(await screen.findByText(/Không đọc được ảnh/)).toBeVisible();
  await tap("Chọn ảnh từ thư viện");
  expect(await screen.findByText(/Ảnh có thể bị mờ/)).toBeVisible();
  expect(screen.getByLabelText(analyze)).toBeDisabled();
  await tap("Thêm thành phần");
  await fireEvent.changeText(screen.getByLabelText("Tên thành phần 1"), " Sốt ");
  await fireEvent.changeText(screen.getByLabelText("Khối lượng 1 (g)"), "15,0");
  await tap(consent);
  const button = screen.getByLabelText(analyze);
  await fireEvent.press(button);
  await fireEvent.press(button);
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText(analyze)).toBeDisabled();
  const [url, init] = fetchImpl.mock.calls.at(-1);
  expect(url).toMatch(/\/api\/v1\/meal-scans$/);
  expect(init.headers["Idempotency-Key"]).toHaveLength(36);
  expect(init.headers.Authorization).toMatch(/^Bearer /);
  expect(init.headers).not.toHaveProperty("Content-Type");
  expect(init.credentials).toBe("omit");
  expect(init.body).toBeInstanceOf(FormData);
  expect(append).toHaveBeenCalledWith("photo", { name: "meal.jpg", type: "image/jpeg", uri: "file:///small.jpg" });
  expect(append).toHaveBeenCalledWith("providerDataUseAccepted", "true");
  expect(append).toHaveBeenCalledWith("declaredIngredients", '[{"name":"Sốt","grams":15}]');
  result.resolve(ok(analysis));
  expect(await screen.findByText("Bún cá")).toBeVisible();
  expect(screen.getByText(/Còn 8 credit AI/)).toBeVisible();
  expect(screen.getByText(/chưa tính vào tổng/i)).toBeVisible();
  expect(screen.getByText("Lưu ý dị ứng.")).toBeVisible();
  expect(removeTemporary).toHaveBeenCalledWith("file:///small.jpg");
  await fireEvent.changeText(screen.getByLabelText("Khẩu phần Cá (g)"), "50");
  expect(screen.getByLabelText("Năng lượng, 100 kcal")).toBeVisible();
  expect(post).toHaveBeenCalledTimes(1);
});

it("sau lỗi mạng giữ ảnh, không tự quét lại, thử thủ công dùng lại cùng mã", async () => {
  const { show, fetchImpl } = setup();
  const sent: string[] = [];
  fetchImpl.mockImplementation(async (_url, init) => {
    if (init.method !== "POST") return ok(quota);
    sent.push(init.headers["Idempotency-Key"]);
    if (sent.length === 1) throw new TypeError("offline");
    return ok(analysis);
  });
  await show();
  await tap("Chụp ảnh");
  await tap(consent);
  await tap(analyze);
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  expect(sent).toHaveLength(1);
  await waitFor(() => expect(screen.getByLabelText(analyze)).toBeEnabled());
  await tap(analyze);
  expect(await screen.findByText("Bún cá")).toBeVisible();
  expect(sent).toEqual([expect.any(String), sent[0]]);
});

it("màn quét và luồng kết quả không chứa lời mời thanh toán hay liên kết", () => {
  const root = join(__dirname, "../../src/mealScan");
  const files = readdirSync(root).filter(name => name.endsWith(".tsx")).map(name => join(root, name));
  files.push(join(__dirname, "../../app/meal-scan.tsx"));
  for (const file of files) {
    expect(readFileSync(file, "utf8")).not.toMatch(/mua|nạp|nâng cấp|https?:|pricing|Linking/i);
  }
});

it("giữ lỗi nhận diện sau khi tải lại số lượt, chặn quét khi không đủ credit", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockResolvedValueOnce(ok(quota))
    .mockResolvedValueOnce(fail(422, "MEAL_SCAN_NO_FOOD", "Chưa nhận ra món ăn."))
    .mockResolvedValueOnce(ok({ ...quota, remainingScans: 0, credits: { ...credits, remaining: 1 } }));
  await show();
  await tap("Chọn ảnh từ thư viện");
  await tap(consent);
  await tap(analyze);
  expect(await screen.findByText(/chưa đủ credit/i)).toBeVisible();
  expect(screen.getByText("Chưa nhận ra món ăn.")).toBeVisible();
  expect(screen.queryByText(analyze)).toBeNull();
});

it("bỏ qua khai báo trống, chặn dữ liệu thiếu và yêu cầu đồng ý lại khi sửa", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockResolvedValueOnce(ok(quota));
  await show();
  await tap("Chọn ảnh từ thư viện");
  await tap("Thêm thành phần");
  await fireEvent.changeText(screen.getByLabelText("Tên thành phần 1"), "Dầu");
  await tap(consent);
  await tap(analyze);
  expect(await screen.findByText(/Nhập tên và khối lượng/)).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText("Khối lượng 1 (g)"), "10");
  expect(screen.getByLabelText(analyze)).toBeDisabled();
  expect(fetchImpl.mock.calls.some(([url]) => url.endsWith("/meal-scans"))).toBe(false);
});
