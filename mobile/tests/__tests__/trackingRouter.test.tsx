import "../mealDevice";
import { Tabs } from "expo-router";
import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import Journal from "../../app/journal";
import MealBuilder from "../../app/meal-builder";
import Progress from "../../app/progress";
import Tdee from "../../app/tdee";
import TrainingSchedule from "../../app/training-schedule";
import { AuthGate } from "../../src/auth/AuthGate";
import { member } from "../customerFixtures";
import { ok, pending } from "../fixtures";
import { assessments, calendar, day, progress, week } from "../journalFixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.setTimeout(120_000);

it("giữ mục tiêu từ TDEE khi lần đầu mở Tạo thực đơn phải chờ tải điều kiện ăn", async () => {
  const { session, fetchImpl } = member();
  const settings = pending<Response>();
  fetchImpl.mockReturnValueOnce(settings.promise);
  await renderRouter({
    _layout: () => (
      <AuthGate session={session}>
        <Tabs backBehavior="history" screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="tdee" options={{ href: null }} />
          <Tabs.Screen name="meal-builder" options={{ href: null }} />
        </Tabs>
      </AuthGate>
    ),
    tdee: Tdee, "meal-builder": MealBuilder,
  }, { initialUrl: "/tdee" });
  await fireEvent.press(await screen.findByLabelText("Tự nhập dinh dưỡng"));
  await fireEvent.changeText(screen.getByLabelText("Đạm (g)"), "120");
  await fireEvent.changeText(screen.getByLabelText("Tinh bột (g)"), "200");
  await fireEvent.changeText(screen.getByLabelText("Chất béo (g)"), "50");
  await fireEvent.press(screen.getByLabelText("Dùng cho thực đơn"));
  expect(await screen.findByText("Đang tải điều kiện ăn…")).toBeVisible();
  settings.resolve(ok({
    preferences: {
      reviewedAt: "2026-12-10T00:00:00.000Z", allergyStatus: "none_known",
      otherAllergenText: "", allergens: [], budgetVndPerDay: null,
    },
    usage: { serviceKey: "meal_plan", tier: "user", remaining: 1, limit: 1, resetAt: null },
    canSave: true,
  }));
  await fireEvent.press(await screen.findByLabelText("Đổi mục tiêu"));
  expect(await screen.findByLabelText("Đạm (g)")).toHaveDisplayValue("120");
  expect(screen.getByLabelText("Tinh bột (g)")).toHaveDisplayValue("200");
  expect(screen.getByLabelText("Chất béo (g)")).toHaveDisplayValue("50");
  expect(screen.getByLabelText("Gợi ý thực đơn")).toBeEnabled();
  await fireEvent.press(screen.getByLabelText("Tính TDEE"));
  await fireEvent.press(await screen.findByLabelText("Đặt lại"));
  await fireEvent.changeText(screen.getByLabelText("Đạm (g)"), "95");
  await fireEvent.press(screen.getByLabelText("Dùng cho thực đơn"));
  expect(await screen.findByText("Mục tiêu cả ngày")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Đổi mục tiêu"));
  expect(screen.getByLabelText("Đạm (g)")).toHaveDisplayValue("95");
  expect(screen.getByLabelText("Tinh bột (g)")).toHaveDisplayValue("0");
});

it.each([
  ["2030-01-16", "14/01/2030 đến 20/01/2030"],
  ["2030-01-02", "31/12/2029 đến 06/01/2030"],
])("mở lại lịch từ %s bỏ tuần đã duyệt và xác nhận hủy của buổi cũ", async (dateKey, range) => {
  const { session, fetchImpl } = member();
  const booking = {
    id: "a".repeat(24), occurrenceDateKey: "2030-01-09", startTime: "18:00", endTime: "19:00",
    exerciseType: "Gym", trainerName: "An", notes: "Buổi cũ", revision: 1, status: "scheduled",
    canCancel: true, canEdit: false, lastEditAt: null,
  };
  fetchImpl.mockImplementation((url: string) => {
    const startDateKey = new URL(url).searchParams.get("dateKey");
    return ok({ startDateKey, trainerName: "An", items: startDateKey === "2030-01-07" ? [booking] : [] });
  });
  await renderRouter({
    _layout: () => (
      <AuthGate session={session}>
        <Tabs backBehavior="history" screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="training-schedule" options={{ href: null }} />
        </Tabs>
      </AuthGate>
    ),
    index: () => null, "training-schedule": TrainingSchedule,
  }, { initialUrl: "/training-schedule?dateKey=2030-01-02" });
  await fireEvent.press(await screen.findByLabelText("Tuần sau"));
  await fireEvent.press(await screen.findByLabelText("Buổi bạn tự đặt, Thứ Tư 09/01, 18:00"));
  await fireEvent.press(await screen.findByLabelText("Hủy buổi này"));
  expect(await screen.findByLabelText("Xác nhận hủy lịch")).toBeVisible();
  await testRouter.navigate("/");
  await testRouter.push("/training-schedule?dateKey=" + dateKey);
  expect(screen.queryByLabelText("Xác nhận hủy lịch")).toBeNull();
  expect(await screen.findByText(range)).toBeVisible();
  expect(await screen.findByText("Tuần này chưa có lịch tập.")).toBeVisible();
  expect(screen.queryByText("Buổi cũ")).toBeNull();
});

it("đang ở tab ẩn vẫn mở đúng phần khi bấm lại cùng đường dẫn thông báo", async () => {
  const { session, fetchImpl } = member();
  fetchImpl.mockImplementation((url: string) => {
    const path = url.split("/api/v1")[1] ?? "";
    if (path.startsWith("/progress")) return ok(progress);
    if (path.startsWith("/body-assessments")) return ok(assessments);
    if (path.startsWith("/coaching-habits")) return ok({ dateKey: day.dateKey, items: [] });
    if (path.startsWith("/wellness-targets")) return ok(null);
    if (path.endsWith("/timeline")) return ok([]);
    if (path.endsWith("/me")) return ok(calendar);
    if (path.startsWith("/weekly-checkins")) return ok({ ...week, weekStartDateKey: path.split("/").at(-1) });
    return ok(day);
  });
  const daily = "/journal?dateKey=" + day.dateKey;
  const composition = "/progress?section=composition";
  await renderRouter({
    _layout: () => (
      <AuthGate session={session}>
        <Tabs screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="journal" options={{ href: null }} />
          <Tabs.Screen name="progress" options={{ href: null }} />
        </Tabs>
      </AuthGate>
    ),
    index: () => null, journal: Journal, progress: Progress,
  }, { initialUrl: daily });
  const sleep = await screen.findByLabelText("Giấc ngủ (giờ)");
  await fireEvent.changeText(sleep, "7,5");
  await fireEvent.press(screen.getByLabelText("Báo cáo tuần"));
  expect(await screen.findByLabelText("Vòng eo (cm)")).toBeVisible();
  await testRouter.navigate(daily);
  expect(await screen.findByLabelText("Giấc ngủ (giờ)")).toHaveDisplayValue("7,5");
  await testRouter.navigate(composition);
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  await testRouter.navigate("/progress?section=body");
  await fireEvent.press(await screen.findByLabelText("Phân bố thành phần cơ thể"));
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Quay lại"));
  expect(await screen.findByLabelText("Lịch sử số đo")).toBeVisible();
  expect(screen.queryByText("Đo buổi sáng")).toBeNull();
  await testRouter.navigate(composition);
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  const weekly = "/journal?dateKey=" + week.weekStartDateKey + "&section=weekly";
  await testRouter.navigate(weekly);
  await fireEvent.press(await screen.findByLabelText("Đổi tuần"));
  await fireEvent.press(await screen.findByLabelText("Tuần 1, 01/12 – 13/12"));
  expect(await screen.findByText("1 đến 13 tháng 12")).toBeVisible();
  await testRouter.navigate(weekly);
  expect(await screen.findByText("14 đến 20 tháng 12")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Đổi tuần"));
  expect(await screen.findByLabelText("Tuần 2, 14/12 – 20/12")).toBeChecked();
});
