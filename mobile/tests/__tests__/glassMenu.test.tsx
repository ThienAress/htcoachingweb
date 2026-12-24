import "../mealDevice";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { router } from "expo-router";
import { AccessibilityInfo, Animated, DeviceEventEmitter, Platform, StyleSheet } from "react-native";
import { MemberContext } from "../../src/auth/member";
import { MealLaunchProvider } from "../../src/meals/MealLaunch";
import { light } from "../../src/theme";
import { GlassMenu } from "../../src/ui/GlassMenu";
import { member } from "../customerFixtures";
import { profile } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));

const navigateToTab = jest.fn();
const emit = jest.fn((event: { type: string; target: string }) => ({
  ...event, defaultPrevented: false, preventDefault: jest.fn(),
}));
const { session } = member();
const onCover = jest.fn();
function menu(active = "index", scan = true, coach = false, unread = false) {
  const routes = (unread ? ["coach", "coach-meals", "account"] : coach ? ["coach", "coach-history", "account"]
    : ["index", "meals", "training", "account", "notifications", "meal-plans"]).map(name => ({ name, key: name }));
  const props = {
    state: { index: routes.findIndex(item => item.name === active), routes },
    descriptors: {}, emitter: { emit }, navigateToTab, insets: { top: 0, left: 0, bottom: 34, right: 0 },
  } as BottomTabBarProps;
  return (
    <MemberContext.Provider value={{
      session, profile, mode: coach ? "coach" : "customer", canDelete: false, checkinEnabled: coach,
      f1Enabled: false, clientsEnabled: false, mealFeedEnabled: false, assistantEnabled: false, mealScanEnabled: scan,
    }}>
      <MealLaunchProvider><GlassMenu {...props} targets={{}} onCover={onCover}
        unread={{ "coach-meals": unread }} /></MealLaunchProvider>
    </MemberContext.Provider>
  );
}

afterEach(restoreViewport);

it("icon Check-in và Lịch sử vẫn đủ nét sau khi rời tab", async () => {
  const strokes = (tree: unknown, found: string[] = []): string[] => {
    const node = tree as { props?: { d?: string; propList?: string[] }; children?: unknown[] } | null;
    if (Array.isArray(tree)) tree.forEach(item => strokes(item, found));
    if (/^M(8\.5 13\.5|12 7v)/.test(node?.props?.d ?? "")) found.push(String(node?.props?.propList?.includes("stroke")));
    node?.children?.forEach(item => strokes(item, found));
    return found;
  };
  const view = await render(menu("coach", false, true));
  expect(strokes(view.toJSON())).toEqual(["true", "true"]);
  await view.rerender(menu("account", false, true));
  expect(strokes(view.toJSON())).toEqual(["true", "true"]);
});

it("chấm báo cáo chưa xem ẩn khi đang đứng ở chính mục đó", async () => {
  const dots = () => JSON.stringify(screen.toJSON()).split(light.badge).length - 1;
  const view = await render(menu("coach", false, true, true));
  expect(dots()).toBe(1);
  await view.rerender(menu("coach-meals", false, true, true));
  expect(dots()).toBe(0);
  expect(screen.getByRole("tab", { name: "Bữa ăn khách" })).toHaveAccessibilityValue({ text: "có báo cáo chưa xem" });
});

it.each(screenWidths)("menu có lựa chọn và nút ghi đủ lớn ở %i px", async width => {
  setViewport(width, 1.3);
  const view = await render(menu());
  expect(screen.getByRole("tab", { name: "Hôm nay", selected: true })).toBeVisible();
  const meals = screen.getByRole("tab", { name: "Bữa ăn", selected: false });
  expect(meals).toHaveStyle({ minWidth: 48, height: 52 });
  expect(screen.getByRole("button", { name: "Ghi" })).toHaveStyle({ width: 70, borderWidth: 5 });
  // Ô không có bề rộng cụ thể thì trên iPhone ô đầu chiếm hết thanh và đẩy các mục khác ra ngoài màn hình.
  const slots = ["Hôm nay", "Bữa ăn", "Tập luyện", "Tài khoản"]
    .map(name => Number(StyleSheet.flatten(screen.getByRole("tab", { name }).parent?.props.style).width));
  expect(Math.min(...slots)).toBeGreaterThanOrEqual(48);
  expect(slots.reduce((sum, value) => sum + value)).toBeCloseTo(Math.min(620, width) - 32 - 12);
  await fireEvent.press(meals);
  expect(emit).toHaveBeenCalledWith({ type: "tabPress", target: "meals", canPreventDefault: true });
  expect(navigateToTab).toHaveBeenCalledWith("meals");
  await view.rerender(menu("meal-plans"));
  expect(screen.getByRole("tab", { name: "Bữa ăn", selected: true })).toBeVisible();
  await view.rerender(menu("notifications"));
  expect(screen.queryByRole("tab")).toBeNull();
});

it("mở và đóng Ghi nhanh bằng nút giữa hoặc nền mờ, chuyển sang quét", async () => {
  await render(menu());
  for (const close of ["Đóng Ghi nhanh", "Đóng bảng Ghi nhanh"]) {
    await fireEvent.press(screen.getByRole("button", { name: "Ghi" }));
    // Bảng trượt vào từ trong suốt, chờ khung hình đầu.
    await waitFor(() => expect(screen.getByLabelText("Chụp bữa ăn")).toBeVisible());
    for (const name of ["Chụp bữa ăn", "Quét món ăn", "Ghi bằng chữ", "Nhật ký hôm nay"]) {
      expect(screen.getByRole("button", { name })).toBeVisible();
    }
    await fireEvent.press(screen.getByRole("button", { name: close }));
    expect(screen.queryByLabelText("Chụp bữa ăn")).toBeNull();
  }
  await fireEvent.press(screen.getByLabelText("Ghi"));
  await fireEvent.press(screen.getByLabelText("Quét món ăn"));
  expect(router.push).toHaveBeenCalledWith("/meal-scan");
  expect(screen.queryByLabelText("Quét món ăn")).toBeNull();
});

it("báo che màn phía sau khi mở Ghi nhanh, bỏ che khi đóng hoặc khi menu biến mất", async () => {
  const view = await render(menu());
  expect(onCover).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Ghi"));
  expect(onCover).toHaveBeenLastCalledWith(true);
  await fireEvent.press(screen.getByLabelText("Đóng Ghi nhanh"));
  expect(onCover).toHaveBeenLastCalledWith(false);
  await fireEvent.press(screen.getByLabelText("Ghi"));
  await view.unmount();
  expect(onCover).toHaveBeenLastCalledWith(false);
});

it("không mở quét khi cờ tắt, HLV chỉ có các tab được cấp", async () => {
  const view = await render(menu("index", false));
  await fireEvent.press(screen.getByLabelText("Ghi"));
  expect(screen.queryByLabelText("Quét món ăn")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Ghi bằng chữ"));
  expect(router.navigate).toHaveBeenCalledWith({ pathname: "/meals", params: { dateKey: "" } });
  await view.rerender(menu("coach", false, true));
  expect(screen.getByRole("tab", { name: "Check-in", selected: true })).toBeVisible();
  expect(screen.queryByLabelText("Ghi")).toBeNull();
  expect(screen.queryByLabelText("Bữa ăn khách")).toBeNull();
  expect(screen.queryByLabelText("Khách của tôi")).toBeNull();
});

it("giảm chuyển động đổi lựa chọn và mở bảng ngay, không chạy hoạt ảnh", async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
  const view = await render(menu());
  await view.rerender(menu("meals"));
  await fireEvent.press(screen.getByLabelText("Ghi"));
  expect(screen.getByLabelText("Đóng Ghi nhanh")).toBeVisible();
  expect(screen.getByRole("tab", { name: "Bữa ăn", selected: true })).toBeVisible();
  expect(Animated.timing).not.toHaveBeenCalled();
});

it("ẩn khi bàn phím hiện và tự đóng Ghi nhanh", async () => {
  await render(menu());
  await fireEvent.press(screen.getByLabelText("Ghi"));
  await act(() => { DeviceEventEmitter.emit(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow"); });
  expect(screen.queryByLabelText("Bữa ăn")).toBeNull();
  await act(() => { DeviceEventEmitter.emit("keyboardDidHide"); });
  expect(screen.getByLabelText("Ghi")).toBeVisible();
  expect(screen.queryByLabelText("Ghi bằng chữ")).toBeNull();
});
