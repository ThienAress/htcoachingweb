import { fireEvent, render, screen } from "@testing-library/react-native";
import { randomUUID } from "node:crypto";
import { Pressable, Text } from "react-native";
import { testQueue } from "../mealDevice";
import Meals from "../../app/meals";
import { AuthGate } from "../../src/auth/AuthGate";
import { MobileDevice } from "../../src/device";
import { MealLaunchProvider, useMealLaunch } from "../../src/meals/MealLaunch";
import { PushRegistration } from "../../src/push/registerPush";
import * as calendar from "../../src/ui/useVietnamToday";
import { member } from "../customerFixtures";
import { ok } from "../fixtures";
import { emptyDay, logged } from "../mealFixtures";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ dateKey: "2026-12-18" }),
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

function Quick() {
  const launch = useMealLaunch();
  return <Pressable onPress={() => launch?.start({ kind: "text" }, "2026-12-18")}><Text>Ghi thử</Text></Pressable>;
}

async function show(day: object) {
  const clock = jest.spyOn(calendar, "useVietnamToday").mockReturnValue("2026-12-18");
  try {
    const { session, fetchImpl } = member(new MobileDevice(testQueue(), new PushRegistration()));
    fetchImpl.mockImplementation(async () => ok(day));
    await render(<AuthGate session={session}><MealLaunchProvider><Quick /><Meals /></MealLaunchProvider></AuthGate>);
    await screen.findByText("Chưa có thực đơn áp dụng.");
    await fireEvent.press(screen.getByText("Ghi thử"));
  } finally {
    clock.mockRestore();
  }
}

it("ngày còn ghi được thì Ghi nhanh mở phiếu ghi", async () => {
  await show(emptyDay);
  expect(await screen.findByLabelText("Món đã ăn")).toBeVisible();
});

it.each([
  ["đã nộp", { canEdit: false, submittedAt: "2026-12-18T09:00:00.000Z" }, /đã nộp cho huấn luyện viên nên/],
  ["chỉ được xem", { canEdit: false }, /chỉ có thể xem bữa ăn ngày này nên/],
  ["đủ 10 bữa", { entries: Array.from({ length: 10 }, () => ({ ...logged, entryId: randomUUID() })) },
    /đã đủ 10 bữa nên/],
])("ngày %s thì Ghi nhanh báo lý do, không mở phiếu ghi", async (_name, change, reason) => {
  await show({ ...emptyDay, ...change });
  expect(await screen.findByText(reason)).toBeVisible();
  expect(screen.queryByLabelText("Món đã ăn")).toBeNull();
});
