import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import TodayScreen from "../../app/index";
import Notifications from "../../app/notifications";
import TrainingScreen from "../../app/training";
import { AuthGate } from "../../src/auth/AuthGate";
import { NotificationBell } from "../../src/notifications/NotificationBell";
import { vietnamDateKey } from "../../src/ui/dates";
import { inbox, item, member, preferences, today, training } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

it("đổi ngày đúng 0 giờ Việt Nam, cả khi đổi năm", () => {
  expect(vietnamDateKey(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
  expect(vietnamDateKey(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
});

it("Hôm nay tải lại sau lỗi, đúng thứ tự, xem ngày kế và ngày tự quản", async () => {
  const { session, fetchImpl } = member();
  const first = pending<Response>();
  const read = jest.fn().mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(ok({ ...today, partialErrors: ["attendance"] }))
    .mockResolvedValueOnce(ok({ ...today, nextSchedule: null, accessMode: "self_managed" }))
    .mockResolvedValueOnce(ok({
      ...today, accessMode: "blocked", capabilities: { canViewSources: false }, eligibility: { status: "never_coached" },
    }));
  fetchImpl.mockImplementation((url: string) => url.includes("/notifications") ? ok(inbox) : read(url));
  await render(<AuthGate session={session}><TodayScreen /></AuthGate>);
  expect(await screen.findByText(/Đang tải kế hoạch/)).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa mở được ngày này."));
  expect(await screen.findByText("Chưa mở được ngày này.")).toBeVisible();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Deadlift")).toBeVisible();
  expect(screen.getByText(/09:00–10:00 · Tại phòng tập/)).toBeVisible();
  expect(screen.getByText(/Một phần dữ liệu/)).toBeVisible();
  expect(screen.getByText(/75%/)).toBeVisible();
  expect(screen.getByText("Đang thực hiện")).toBeVisible();
  expect(screen.getAllByText(/^(Lịch & bài tập|Dinh dưỡng|Nhật ký & thói quen|Tiến trình cơ thể)$/)
    .map(node => node.props.children)).toEqual(["Lịch & bài tập", "Dinh dưỡng", "Nhật ký & thói quen", "Tiến trình cơ thể"]);
  expect(screen.getByText("Chưa có thực đơn áp dụng")).toBeVisible();
  expect(screen.getByText(/sắp có trên app/)).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Thông báo, 1 chưa đọc"));
  expect(router.push).toHaveBeenCalledWith("/notifications");
  await fireEvent.press(screen.getByLabelText("Ngày tiếp theo"));
  expect(await screen.findByText("Hoàn thiện nhật ký trong ngày")).toBeVisible();
  expect(screen.queryByText("Lịch & bài tập")).toBeNull();
  await fireEvent.press(screen.getByText("Về hôm nay"));
  expect(await screen.findByText("Chưa đăng ký")).toBeVisible();
  expect(screen.queryByText("Việc tiếp theo")).toBeNull();
  expect(read).toHaveBeenLastCalledWith(expect.stringContaining("/today/" + vietnamDateKey()));
});

it("Tập luyện chờ, lỗi, tải lại, xem đúng số buổi và lịch sử theo giờ Việt Nam", async () => {
  const { session, fetchImpl } = member();
  const first = pending<Response>();
  fetchImpl.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok({
    ...training, checkins: [...Array(5).fill(training.checkins[0]), { ...training.checkins[0], note: "Giãn cơ" }], total: 114,
  }));
  await render(<AuthGate session={session}><TrainingScreen /></AuthGate>);
  expect(await screen.findByText(/Đang tải lịch sử/)).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa xem được lịch sử."));
  expect(await screen.findByText("Chưa xem được lịch sử.")).toBeVisible();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Gói tập của tôi")).toBeVisible();
  expect(screen.getByText(/Tổng buổi: 12/)).toBeVisible();
  expect(screen.getAllByText("Còn lại: 8 buổi")).toHaveLength(6);
  expect(screen.getByText(/Tổng lượt check-in: 114/)).toBeVisible();
  expect(screen.getAllByText(/18\/12\/2026/)).toHaveLength(5);
  expect(screen.getAllByText(/Khởi động/)).toHaveLength(5);
  await fireEvent.press(screen.getByLabelText("Trang sau"));
  expect(screen.getByText(/Giãn cơ/)).toBeVisible();
});

it("Tập luyện có hai trạng thái trống", async () => {
  const { session, fetchImpl } = member();
  fetchImpl.mockResolvedValueOnce(ok({ packages: [], checkins: [], total: 0 }));
  await render(<AuthGate session={session}><TrainingScreen /></AuthGate>);
  expect(await screen.findByText("Chưa có gói tập nào.")).toBeVisible();
  expect(screen.getByText("Chưa có lịch sử tập luyện.")).toBeVisible();
});

it("Thông báo tải lại sau lỗi, phân trang và lọc chưa đọc", async () => {
  const { session, fetchImpl } = member();
  const first = pending<Response>();
  fetchImpl.mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(ok({ ...inbox, pagination: { ...inbox.pagination, total: 21 } }))
    .mockResolvedValueOnce(ok({ ...inbox, items: [{ ...item, title: "Trang thứ hai" }],
      pagination: { ...inbox.pagination, page: 2, total: 21 } }))
    .mockResolvedValueOnce(ok({ items: [], unreadCount: 0, pagination: { ...inbox.pagination, total: 0 } }));
  await render(<AuthGate session={session}><Notifications /></AuthGate>);
  expect(await screen.findByText(/Đang tải thông báo/)).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa có kết nối."));
  expect(await screen.findByText("Chưa có kết nối.")).toBeVisible();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Nhật ký ngày")).toBeVisible();
  expect(screen.getByText("Chưa nhập: Căng thẳng")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Trang sau"));
  expect(await screen.findByText("Trang thứ hai")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Chưa đọc"));
  expect(await screen.findByText("Không có thông báo trong mục này.")).toBeVisible();
  expect(fetchImpl).toHaveBeenLastCalledWith(expect.stringContaining("status=unread&page=1"), expect.anything());
});

it("đọc từng thông báo rồi đọc tất cả cập nhật chuông và khoá nút gửi", async () => {
  const { session, fetchImpl } = member();
  const marked = pending<Response>();
  fetchImpl.mockResolvedValueOnce(ok({ ...inbox, unreadCount: 2 })).mockReturnValueOnce(marked.promise)
    .mockResolvedValueOnce(ok({ ...inbox, items: [{ ...item, readAt: item.createdAt }] }))
    .mockResolvedValueOnce(ok({ updated: 1 }))
    .mockResolvedValueOnce(ok({ ...inbox, items: [{ ...item, readAt: item.createdAt }], unreadCount: 0 }));
  await render(<AuthGate session={session}><NotificationBell /><Notifications /></AuthGate>);
  expect(await screen.findByLabelText("Thông báo, 2 chưa đọc")).toBeVisible();
  await fireEvent.press(screen.getByText("Đánh dấu đã đọc"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Đọc tất cả" })).toBeDisabled());
  marked.resolve(ok({ ...item, readAt: item.createdAt }));
  expect(await screen.findByLabelText("Thông báo, 1 chưa đọc")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "Đọc tất cả" })).toBeEnabled());
  await fireEvent.press(screen.getByText("Đọc tất cả"));
  expect(await screen.findByLabelText("Thông báo, 0 chưa đọc")).toBeVisible();
  expect(screen.getByRole("button", { name: "Đọc tất cả" })).toBeDisabled();
});

it("tuỳ chọn có phiên bản, tải lại khi xung đột và xác nhận email lần đầu", async () => {
  const { session, fetchImpl } = member();
  fetchImpl.mockResolvedValueOnce(ok(inbox)).mockResolvedValueOnce(ok(preferences))
    .mockResolvedValueOnce(fail(409, "CONFLICT", "Tùy chọn đã thay đổi."))
    .mockResolvedValueOnce(ok({ ...preferences, revision: 4 }))
    .mockResolvedValueOnce(ok({ ...preferences, revision: 5, customerEmailConfigured: true, checkinEmail: true }));
  await render(<AuthGate session={session}><Notifications /></AuthGate>);
  await fireEvent.press(await screen.findByText("Cài đặt thông báo"));
  const comments = await screen.findByLabelText("Bình luận huấn luyện");
  expect(comments.props.hitSlop).toBeGreaterThanOrEqual(10);
  await fireEvent(comments, "valueChange", true);
  await fireEvent.press(screen.getByText("Lưu tùy chọn"));
  expect(await screen.findByText("Tùy chọn đã thay đổi.")).toBeVisible();
  expect(JSON.parse(fetchImpl.mock.calls[4][1].body)).toEqual({
    inAppEnabled: true, comments: true, journal: true, weekly: true, expectedRevision: 3,
  });
  await waitFor(() => expect(screen.getByLabelText("Bình luận huấn luyện").props.value).toBe(false));
  await fireEvent.press(screen.getByText("Email thông báo"));
  await fireEvent.press(screen.getByText("Lưu"));
  expect(await screen.findByText(/chọn ít nhất một email/)).toBeVisible();
  await fireEvent(screen.getByLabelText("Thông báo check-in buổi tập"), "valueChange", true);
  await fireEvent.press(screen.getByText("Lưu"));
  expect(await screen.findByText("Đã lưu.")).toBeVisible();
  expect(JSON.parse(fetchImpl.mock.calls.at(-1)[1].body)).toMatchObject({
    expectedRevision: 4, checkinEmail: true, morningHealthEmail: false,
  });
  expect(screen.getByLabelText("Thông báo check-in buổi tập")).toBeDisabled();
});
