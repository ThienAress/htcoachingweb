import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { testQueue } from "../mealDevice";
import MealPlans from "../../app/meal-plans";
import { AuthGate } from "../../src/auth/AuthGate";
import { MobileDevice } from "../../src/device";
import { PushRegistration } from "../../src/push/registerPush";
import { member } from "../customerFixtures";
import { ok } from "../fixtures";
import { emptyDay, mealDay } from "../mealFixtures";
import { restoreViewport, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

afterEach(restoreViewport);

it("tổng của thực đơn trong ngày không bị gọi là TDEE", async () => {
  const { session, fetchImpl } = member(new MobileDevice(testQueue(), new PushRegistration()));
  fetchImpl.mockImplementation(async () => ok(mealDay));
  await render(<AuthGate session={session}><MealPlans /></AuthGate>);
  expect(await screen.findByText("Tổng thực đơn hôm nay")).toBeVisible();
  expect(screen.queryByText(/TDEE\)/)).toBeNull();
  expect(screen.getByRole("button", { name: "Tính TDEE" })).toBeEnabled();
});

it("tài khoản chưa có dữ liệu được mời tính TDEE và có thể mở danh sách đã lưu", async () => {
  setViewport(320, 2);
  const { session, fetchImpl } = member(new MobileDevice(testQueue(), new PushRegistration()));
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/saved-meal-plans")
    ? { page: 1, total: 0, limit: 20, items: [] } : emptyDay));
  await render(<AuthGate session={session}><MealPlans /></AuthGate>);
  expect(await screen.findByText("Hôm nay chưa có thực đơn.")).toBeVisible();
  expect(screen.queryByText(/kcal/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Tính TDEE" }));
  expect(router.push).toHaveBeenCalledWith("/tdee");
  await fireEvent.press(screen.getByRole("button", { name: "Thực đơn đã lưu" }));
  expect(await screen.findByText("Bạn chưa lưu thực đơn nào.")).toBeVisible();
  await fireEvent.press(screen.getByRole("button", { name: "Soạn thực đơn mới" }));
  expect(router.push).toHaveBeenCalledWith("/meal-builder");
});
