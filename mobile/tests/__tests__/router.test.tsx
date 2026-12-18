import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import { devices, ok, profile, tokens } from "../fixtures";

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
  const send = jest.spyOn(global, "fetch").mockImplementation(async url => {
    switch (new URL(String(url)).pathname) {
      case "/api/v1/auth/google": return ok(tokens(1));
      case "/api/v1/me": return ok(profile);
      case "/api/v1/auth/sessions": return ok({ sessions: devices });
      case "/api/v1/auth/logout": return ok({ loggedOut: true });
      default: throw new Error("Yêu cầu ngoài kịch bản");
    }
  });
  try {
    await renderRouter({
      _layout: require("../../app/_layout").default,
      index: require("../../app/index").default,
      meals: require("../../app/meals").default,
      training: require("../../app/training").default,
      account: require("../../app/account").default,
    });
    await fireEvent.press(await screen.findByText("Tiếp tục với Google"));
    expect(await screen.findByText(/lịch hoạt động hằng ngày/)).toBeVisible();
    for (const label of ["Hôm nay", "Bữa ăn", "Tập luyện", "Tài khoản"]) {
      expect(screen.getByLabelText(label)).toBeVisible();
    }
    await testRouter.navigate("/meals");
    expect(screen.getByText(/ghi lại bữa ăn/)).toBeVisible();
    await testRouter.navigate("/training");
    expect(screen.getByText(/lịch tập và hướng dẫn/)).toBeVisible();
    await testRouter.navigate("/account");
    expect(await screen.findByText("Thiết bị này")).toBeVisible();
    expect(screen.getByText(profile.name)).toBeVisible();
    expect(screen.getByText("Khách hàng")).toBeVisible();
    await fireEvent.press(screen.getByText("Đăng xuất trên thiết bị này"));
    expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
    expect(send).toHaveBeenCalledTimes(4);
  } finally {
    send.mockRestore();
  }
});
