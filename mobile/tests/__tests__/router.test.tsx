import "../mealDevice";
import { appRoutes } from "../appRoutes";
import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import { devices, ok, profile, tokens } from "../fixtures";
import { inbox, today, training } from "../customerFixtures";

// Kiểm tra riêng việc mở ngày bữa ăn bên cạnh bảy yêu cầu của luồng cũ.
const mockMealDay = jest.fn(async () => jest.requireActual("../mealFixtures").emptyDay);
const mockCapabilities = jest.fn(async () => jest.requireActual("../coachFixtures").customer);
jest.mock("../../src/api/checkins", () => ({ createCheckinsApi: () => ({ capabilities: mockCapabilities }) }));
const mockPackages = jest.fn(async () => ({ training: [], fitness: [], coach: [] }));
jest.mock("../../src/api/customer", () => {
  const { createCustomerApi } = jest.requireActual("../../src/api/customer");
  return { createCustomerApi: (request: never) => ({ ...createCustomerApi(request), packages: mockPackages }) };
});
const mockContracts = jest.fn(async () => []);
jest.mock("../../src/api/contracts", () => ({ createCoachContractsApi: () => ({}), createMyContractsApi: () => ({ list: mockContracts }) }));
jest.mock("../../src/api/meals", () => ({ createMealsApi: () => ({ day: mockMealDay }) }));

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
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
// Lần chạy cache lạnh (CI) mất gần 60 giây để biên dịch Expo Router và các màn require trong test.
jest.setTimeout(120_000);

jest.mock("../../src/auth/providers", () => ({
  googleCredentials: async () => ({ idToken: jest.requireActual("node:crypto").randomUUID(), clientType: "ios" }),
}));

it("từ đăng nhập vào đủ bốn tab, xem thiết bị thật từ DTO, đăng xuất về màn chào", async () => {
  const send = jest.fn(async (url: URL) => {
    switch (new URL(String(url)).pathname) {
      case "/api/v1/auth/google": return ok(tokens(1));
      case "/api/v1/me": return ok(profile);
      case "/api/v1/auth/sessions": return ok({ sessions: devices });
      case "/api/v1/auth/logout": return ok({ loggedOut: true });
      default: throw new Error("Yêu cầu ngoài kịch bản");
    }
  });
  const reads = jest.fn(async (url: URL) => {
    if (url.pathname.startsWith("/api/v1/today/")) return ok(today);
    if (url.pathname === "/api/v1/me/training") return ok(training);
    return ok(inbox);
  });
  const transport = jest.spyOn(global, "fetch").mockImplementation(async input => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/api/v1/today/") ||
        url.pathname === "/api/v1/me/training" || url.pathname === "/api/v1/notifications") return reads(url);
    return send(url);
  });
  try {
    await renderRouter(appRoutes());
    await fireEvent.press(await screen.findByText("Tiếp tục với Google"));
    expect(await screen.findByText(/lịch hoạt động hằng ngày/)).toBeVisible();
    for (const label of ["Hôm nay", "Bữa ăn", "Tập luyện", "Tài khoản"]) {
      expect(screen.getByLabelText(label)).toBeVisible();
    }
    expect(await screen.findByText("Deadlift")).toBeVisible();
    await fireEvent.press(screen.getByRole("button", { name: "Ghi" }));
    expect(await screen.findByLabelText("Chụp bữa ăn")).toBeTruthy();
    expect(screen.queryByLabelText("Mở bữa ăn trong ngày")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Đóng Ghi nhanh"));
    expect(screen.getByLabelText("Mở bữa ăn trong ngày")).toBeVisible();
    await fireEvent.press(await screen.findByLabelText("Thông báo, 1 chưa đọc"));
    expect(await screen.findByText("Nhật ký ngày")).toBeVisible();
    await fireEvent.press(screen.getByLabelText("Quay lại"));
    expect(await screen.findByText("Deadlift")).toBeVisible();
    await testRouter.navigate("/meals");
    expect(await screen.findByText("Chụp bữa đầu tiên")).toBeVisible();
    expect(mockMealDay).toHaveBeenCalledTimes(1);
    await testRouter.navigate("/training");
    expect(screen.getByLabelText("Lịch tập")).toBeVisible();
    expect(await screen.findByText(training.packages[0]!.package)).toBeVisible();
    await testRouter.navigate("/khong-co");
    expect(await screen.findByText("Không tìm thấy trang")).toBeVisible();
    await fireEvent.press(screen.getByText("Về trang chủ"));
    expect(await screen.findByText(/lịch hoạt động hằng ngày/)).toBeVisible();
    await testRouter.navigate("/account");
    await fireEvent.press(await screen.findByText("Thiết bị đăng nhập"));
    expect(await screen.findByText("Thiết bị này")).toBeVisible();
    await fireEvent.press(screen.getByLabelText("Quay lại"));
    expect(await screen.findByText(profile.name)).toBeVisible();
    expect(screen.getByText("A").parent).toHaveStyle({ minWidth: 72, minHeight: 72 });
    expect(screen.getByText("Khách hàng")).toBeVisible();
    await fireEvent.press(screen.getByText("Đăng xuất trên thiết bị này"));
    expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
    expect(send).toHaveBeenCalledTimes(4);
    expect(mockCapabilities).toHaveBeenCalledTimes(1);
    expect(mockPackages).toHaveBeenCalledTimes(1);
    expect(mockContracts).toHaveBeenCalledTimes(1);
    expect(reads).toHaveBeenCalledTimes(3);
    expect(transport).toHaveBeenCalledTimes(7);
  } finally {
    transport.mockRestore();
  }
});
