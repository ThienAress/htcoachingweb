import "../mealDevice";
import type { PromptEligibility, Today, Training } from "@htcoaching/contracts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import TodayScreen from "../../app/index";
import TrainingScreen from "../../app/training";
import { AuthGate } from "../../src/auth/AuthGate";
import { vietnamDateKey } from "../../src/ui/dates";
import { member, today, training } from "../customerFixtures";
import { ok } from "../fixtures";

jest.mock("expo-router", () => ({
  useIsFocused: () => true, useLocalSearchParams: () => ({}), router: { push: jest.fn(), replace: jest.fn() },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
beforeEach(() => jest.clearAllMocks());

const label = "Đánh giá bản thân";
const eligibility: PromptEligibility = {
  eligible: false, accessMode: "self_managed", hasActiveCustomerPlan: true, hasCoaching: false, hasSelfAssessmentHistory: false,
};
type Case = { mode: Today["accessMode"]; access?: Partial<PromptEligibility>; packages?: Training["packages"] };

/** Mở Hôm nay rồi Tập luyện, hoặc vào thẳng Tập luyện, như khách dùng app. */
async function mount({ mode, access, packages = [] }: Case, screens = <><TodayScreen /><TrainingScreen /></>) {
  const { session, fetchImpl } = member();
  const asked: string[] = [];
  fetchImpl.mockImplementation(async (url: string) => {
    const path = url.split("/api/v1")[1]!;
    if (path === "/today/prompt-eligibility") { asked.push(path); return ok({ ...eligibility, ...access }); }
    if (path.startsWith("/today/")) return ok({ ...today, dateKey: vietnamDateKey(), accessMode: mode, nextSchedule: null });
    if (path.startsWith("/me/training")) return ok({ ...training, packages });
    if (path.startsWith("/notifications")) return ok({ items: [], unreadCount: 0, pagination: { total: 0, page: 1, limit: 20 } });
    return new Promise<Response>(() => undefined);
  });
  await render(<AuthGate session={session}>{screens}</AuthGate>);
  return asked;
}
const waiting = { package: "Gói chưa duyệt", totalSessions: 12, sessions: 12 };

it("khách HT Fitness+ thấy mục này ở cả Hôm nay lẫn Tập luyện, kể cả khi còn gói tập chưa duyệt", async () => {
  const asked = await mount({ mode: "self_managed", packages: [waiting] });
  await waitFor(() => expect(screen.getAllByLabelText(new RegExp("^" + label))).toHaveLength(2));
  for (const link of screen.getAllByLabelText(new RegExp("^" + label))) {
    await fireEvent.press(link);
    expect(router.push).toHaveBeenLastCalledWith("/self-assessment");
  }
  expect(router.push).toHaveBeenCalledTimes(2);
  expect(asked).toEqual([]);
});

it("khách tập với HLV không thấy mục này và app không hỏi thêm máy chủ", async () => {
  const asked = await mount({ mode: "coaching" });
  expect(await screen.findByLabelText(/^Giáo án của tôi/)).toBeVisible();
  expect(screen.queryByLabelText(new RegExp("^" + label))).toBeNull();
  expect(asked).toEqual([]);
});

it.each([[true, 1], [false, 0]])("hết gói thì chỉ hiện khi còn kết quả cũ: %s", async (hasSelfAssessmentHistory, count) => {
  const asked = await mount({ mode: "blocked", access: { accessMode: "blocked", hasActiveCustomerPlan: false, hasSelfAssessmentHistory } });
  await waitFor(() => expect(asked).toHaveLength(1));
  expect(await screen.findByLabelText(/^Giáo án của tôi/)).toBeVisible();
  await waitFor(() => expect(screen.queryAllByLabelText(new RegExp("^" + label))).toHaveLength(count));
});

it("vào thẳng Tập luyện khi chưa mở Hôm nay thì hỏi máy chủ quyền của khách", async () => {
  const asked = await mount({ mode: "self_managed" }, <TrainingScreen />);
  expect(await screen.findByLabelText(new RegExp("^" + label))).toBeVisible();
  expect(asked).toHaveLength(1);
});
