import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking } from "react-native";
import TodayScreen from "../../app/index";
import { AuthGate } from "../../src/auth/AuthGate";
import { DeviceEvents } from "../../src/push/DeviceEvents";
import { listenForTaps } from "../../src/push/registerPush";
import { inbox, member, today } from "../customerFixtures";
import { ok } from "../fixtures";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/push/registerPush", () => ({ listenForTaps: jest.fn() }));
afterEach(() => jest.restoreAllMocks());

it("mở ngày đang xem và tiến trình từ Hôm nay", async () => {
  const { session, fetchImpl } = member();
  const key = "2026-12-12";
  fetchImpl.mockImplementation((url: string) =>
    ok(url.includes("/notifications") ? inbox : { ...today, dateKey: key, nextSchedule: null }));
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText("Mở nhật ký và thói quen"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/journal", params: { dateKey: key } });
  expect(screen.getByRole("button", { name: "Mở nhật ký và thói quen" })).toHaveTextContent("Nhật kýĐã hoàn thành");
  expect(screen.queryByText(/trên web/)).toBeNull();
  await fireEvent.press(screen.getByLabelText("Mở tiến trình cơ thể"));
  expect(router.push).toHaveBeenCalledWith("/progress");
});

it("chào mừng khi chưa đăng ký mà không dẫn ra trang giá", async () => {
  const { session, fetchImpl } = member();
  const link = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/notifications") ? inbox : {
    ...today, accessMode: "blocked", eligibility: { status: "never_coached" }, capabilities: { canViewSources: false },
  }));
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  expect(await screen.findByText("Bắt đầu với phần miễn phí")).toBeVisible();
  expect(screen.queryByText(/Xem gói|quét món ăn/i)).toBeNull();
  expect(link).not.toHaveBeenCalled();
});

it("bấm thông báo nhận xét ngày, duyệt tuần và công bố đánh giá mở đúng màn", async () => {
  const { session } = member();
  await render(<AuthGate session={session}><DeviceEvents /></AuthGate>);
  await waitFor(() => expect(listenForTaps).toHaveBeenCalled());
  const open = (listenForTaps as jest.Mock).mock.calls.at(-1)[0];
  open("/meals?dateKey=2026-12-18");
  open("/journal?dateKey=2026-12-14&section=weekly");
  open("/progress?section=composition");
  open("/contracts?id=" + "a".repeat(24));
  expect((router.navigate as jest.Mock).mock.calls).toEqual([
    ["/journal?dateKey=2026-12-18"], ["/journal?dateKey=2026-12-14&section=weekly"], ["/progress?section=composition"],
    ["/contracts?id=" + "a".repeat(24)],
  ]);
});
