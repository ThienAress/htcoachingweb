import "../mealDevice";
import { appRoutes } from "../appRoutes";
import { act, fireEvent, renderRouter, screen, testRouter, waitFor } from "expo-router/testing-library";
import { administrator, both, checkin, coachMember, history, order, trainer } from "../coachFixtures";
import { devices, ok } from "../fixtures";
import { inbox, today, training } from "../customerFixtures";
import { emptyDay } from "../mealFixtures";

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

// Client của ứng dụng lấy fetch một lần khi nạp module gốc.
const transport = jest.spyOn(global, "fetch");
afterAll(() => transport.mockRestore());

it.each([trainer, administrator, both])("khởi động và điều hướng đúng khu vực %j", async rights => {
  const { send, fetchImpl, capabilities } = coachMember(rights);
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/orders/checkin-options") return ok([order]);
    if (path.startsWith("/check-ins?")) return ok(history);
    if (path === "/auth/sessions") return ok({ sessions: devices });
    if (path === "/auth/logout") return ok({ loggedOut: true });
    if (path.startsWith("/today/")) return ok(today);
    if (path.startsWith("/me/training")) return ok(training);
    if (path.startsWith("/meal")) return ok(emptyDay);
    if (path.startsWith("/notifications")) return ok(inbox);
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  expect(await screen.findByLabelText(/Check-in cho Bảo Anh/)).toBeVisible();
  expect(capabilities).toHaveBeenCalledTimes(1);
  for (const title of ["Check-in", "Lịch sử", "Tài khoản"]) {
    expect(screen.getByLabelText(title)).toBeVisible();
  }
  expect(screen.queryByLabelText("Hôm nay")).toBeNull();
  expect(screen.queryByLabelText("Bữa ăn")).toBeNull();
  expect(screen.queryByLabelText("Bữa ăn khách")).toBeNull();
  expect(fetchImpl.mock.calls.map(call => call[0])).toEqual(["/orders/checkin-options"]);
  await testRouter.navigate("/coach-history");
  expect(await screen.findByLabelText(new RegExp("Xem check-in của " + checkin.name))).toBeVisible();
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Thiết bị đăng nhập"));
  expect(await screen.findByText("Thiết bị này")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Quay lại"));
  expect(!!screen.queryByText("Trang quản trị trên web")).toBe(rights.canDelete);
  expect(!!screen.queryByText("Xóa tài khoản")).toBe(rights.customerMode);
  if (rights === both) {
    await fireEvent.press(screen.getByText("Chuyển sang Khách"));
    expect(await screen.findByLabelText("Hôm nay")).toBeVisible();
    expect(screen.queryByLabelText("Lịch sử")).toBeNull();
    await testRouter.navigate("/account");
    await fireEvent.press(await screen.findByText("Chuyển sang HLV"));
    expect(await screen.findByLabelText("Check-in")).toBeVisible();
    await testRouter.navigate("/account");
  }
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
  expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
});

it("menu báo có báo cáo bữa ăn chưa xem và bỏ dấu khi đã xem hết", async () => {
  const { send, fetchImpl } = coachMember({ ...trainer, mealFeedEnabled: true, checkinEnabled: true });
  let unread = 2;
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/orders/checkin-options") return ok([order]);
    if (path.startsWith("/coach-meals?")) return ok({ items: [], total: 0, unread, page: 1, limit: 20 });
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  await waitFor(() => expect(screen.getByLabelText("Bữa ăn khách")).toHaveAccessibilityValue({ text: "có báo cáo chưa xem" }));
  unread = 0;
  await testRouter.navigate("/coach-meals");
  expect(await screen.findByLabelText("Chưa xem, 0")).toBeVisible();
  expect(screen.getByLabelText("Bữa ăn khách")).not.toHaveAccessibilityValue({ text: "có báo cáo chưa xem" });
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
});

it.each([true, false])("mở tab bữa ăn khách độc lập với cờ check-in %s", async checkinEnabled => {
  const { send, fetchImpl } = coachMember({ ...trainer, mealFeedEnabled: true, checkinEnabled });
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/orders/checkin-options") return ok([order]);
    if (path.startsWith("/coach-meals?")) return ok({ items: [], total: 0, unread: 0, page: 1, limit: 20 });
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  expect(await screen.findByLabelText("Bữa ăn khách")).toBeVisible();
  expect(!!screen.queryByLabelText("Check-in")).toBe(checkinEnabled);
  expect(!!screen.queryByLabelText("Lịch sử")).toBe(checkinEnabled);
  if (checkinEnabled) await testRouter.navigate("/coach-meals");
  expect(await screen.findByText("Chưa có báo cáo bữa ăn.")).toBeVisible();
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
});

it.each([false, true])("mở Khách của tôi riêng hoặc cùng bốn tab còn lại · %s", async full => {
  const { send, fetchImpl } = coachMember({ ...trainer, clientsEnabled: true, checkinEnabled: full, mealFeedEnabled: full });
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/orders/checkin-options") return ok([order]);
    if (path === "/coach-clients") return ok([]);
    if (path === "/auth/logout") return ok({ loggedOut: true });
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  expect(await screen.findByLabelText("Khách của tôi")).toBeVisible();
  expect(!!screen.queryByLabelText("Check-in")).toBe(full);
  if (full) await testRouter.navigate("/coach-clients");
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
});

it.each([true, false])("Khách của tôi có lối sang Khách F1 đúng theo gói của HLV: %s", async f1Enabled => {
  const { send, fetchImpl } = coachMember({ ...trainer, clientsEnabled: true, checkinEnabled: false, f1Enabled });
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/coach-clients") return ok([]);
    if (path === "/f1-customers") return ok([{ id: "a".repeat(24), code: "F1-0001", name: "Trần Bảo Anh", stage: "intake", readiness: "pending" }]);
    if (path === "/auth/logout") return ok({ loggedOut: true });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
  expect(!!screen.queryByLabelText("Khách F1")).toBe(f1Enabled);
  if (f1Enabled) {
    await fireEvent.press(screen.getByLabelText("Khách F1"));
    expect(await screen.findByLabelText(/^Mở Trần Bảo Anh/)).toBeVisible();
    await fireEvent.press(screen.getByLabelText("Khách của tôi"));
    expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
  }
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
});

it("sang tab khác hoặc khóa máy giữa chừng, quay lại vẫn còn buổi đang đặt", async () => {
  const { AppState } = jest.requireActual<typeof import("react-native")>("react-native");
  const listeners = new Set<(state: "active" | "background") => void>();
  const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    listeners.add(listener as never);
    return { remove: () => { listeners.delete(listener as never); } } as never;
  });
  const become = (state: "active" | "background") => act(async () => { listeners.forEach(listener => listener(state)); });
  const { send, fetchImpl } = coachMember({ ...trainer, clientsEnabled: true, checkinEnabled: true });
  fetchImpl.mockImplementation((path: string) => {
    if (path === "/orders/checkin-options") return ok([order]);
    if (path === "/coach-clients") return ok([]);
    if (path.startsWith("/coach-schedules/busy-times?")) return ok([]);
    if (path.startsWith("/coach-schedules?")) return ok({ page: 1, limit: 20, total: 0, items: [] });
    if (path === "/auth/logout") return ok({ loggedOut: true });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  expect(await screen.findByLabelText("Khách của tôi")).toBeVisible();
  await testRouter.navigate("/coach-clients");
  await fireEvent.press(await screen.findByLabelText("Lịch dạy"));
  await fireEvent.press(await screen.findByLabelText("Đặt buổi"));
  await fireEvent.changeText(await screen.findByLabelText("Ghi chú"), "Mang dây kháng lực");
  await testRouter.navigate("/coach");
  await waitFor(() => expect(screen.queryByLabelText("Ghi chú")).toBeNull());
  await testRouter.navigate("/coach-clients");
  expect(await screen.findByLabelText("Ghi chú")).toHaveDisplayValue("Mang dây kháng lực");
  await become("background");
  expect(screen.queryByLabelText("Ghi chú")).toBeNull();
  await become("active");
  expect(await screen.findByLabelText("Ghi chú")).toHaveDisplayValue("Mang dây kháng lực");
  await testRouter.navigate("/account");
  await fireEvent.press(await screen.findByText("Đăng xuất trên thiết bị này"));
  expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
  spy.mockRestore();
});
