import "../mealDevice";
import { Tabs } from "expo-router";
import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import Journal from "../../app/journal";
import Progress from "../../app/progress";
import { AuthGate } from "../../src/auth/AuthGate";
import { member } from "../customerFixtures";
import { ok } from "../fixtures";
import { assessments, calendar, day, progress, week } from "../journalFixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.setTimeout(120_000);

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
  await fireEvent.press(screen.getByLabelText("Số đo cơ thể"));
  expect(await screen.findByText("Chỉ số cơ thể")).toBeVisible();
  await testRouter.navigate(composition);
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  const weekly = "/journal?dateKey=" + week.weekStartDateKey + "&section=weekly";
  await testRouter.navigate(weekly);
  await fireEvent.press(await screen.findByLabelText("Tuần 1, 01/12 – 13/12"));
  expect(screen.getByLabelText("Tuần 1, 01/12 – 13/12")).toBeChecked();
  await testRouter.navigate(weekly);
  expect(await screen.findByLabelText("Tuần 2, 14/12 – 20/12")).toBeChecked();
});
