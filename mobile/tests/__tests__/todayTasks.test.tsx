import { act, render, screen } from "@testing-library/react-native";
import TodayScreen from "../../app/index";
import { AuthGate } from "../../src/auth/AuthGate";
import { inbox, member, today } from "../customerFixtures";
import { ok, pending } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

afterEach(restoreViewport);

it.each(screenWidths)("chỉ đếm việc hoàn thành và chỉ tải ngày đang xem ở %i", async width => {
  setViewport(width);
  const { session, fetchImpl } = member();
  const moduleProgress = { training: { percent: 100 }, nutrition: { percent: 99 }, journal: { percent: 100 } };
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/notifications") ? inbox : {
    ...today, summary: { ...today.summary, moduleProgress },
  }));
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  expect(await screen.findByRole("header", { name: "Còn 1 việc là đủ tạ" })).toBeVisible();
  expect(screen.getByRole("image", { name: "Đã xong 2 trên 3 việc hôm nay" })).toBeVisible();
  expect(fetchImpl.mock.calls.filter(([url]) => url.includes("/today/"))).toHaveLength(1);
});

it("khách tự theo dõi có hai việc ở cả thanh tạ lẫn dải tuần, chưa tải xong thì không báo số", async () => {
  const { session, fetchImpl } = member();
  const delayed = pending<Response>();
  const moduleProgress = { training: { percent: null }, nutrition: { percent: 100 }, journal: { percent: 40 } };
  fetchImpl.mockImplementation((url: string) => url.includes("/notifications") ? ok(inbox) : delayed.promise);
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  expect(await screen.findByText("Đang tải kế hoạch trong ngày…")).toBeVisible();
  expect(screen.queryByRole("image")).toBeNull();
  await act(async () => delayed.resolve(ok({
    ...today, accessMode: "self_managed", summary: { ...today.summary, moduleProgress },
  })));
  expect(await screen.findByRole("header", { name: "Còn 1 việc là đủ tạ" })).toBeVisible();
  expect(screen.getByRole("image", { name: /^Đã xong 1 trên 2 việc/ })).toBeVisible();
});

it("tài khoản chưa có dữ liệu không báo đã hoàn thành, vẫn mở được nhật ký", async () => {
  setViewport(320, 2);
  const { session, fetchImpl } = member();
  const moduleProgress = { training: { percent: null }, nutrition: { percent: null }, journal: { percent: null } };
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/notifications") ? inbox : {
    ...today, nextSchedule: null, summary: { dayStatus: "unavailable", completionPercent: 0, moduleProgress },
  }));
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  expect(await screen.findByRole("header", { name: "Chưa có dữ liệu trong ngày" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Mở nhật ký và thói quen" })).toBeEnabled();
  expect(screen.queryByText("Đủ tạ rồi")).toBeNull();
  expect(screen.queryByText("Buổi tiếp theo")).toBeNull();
});
