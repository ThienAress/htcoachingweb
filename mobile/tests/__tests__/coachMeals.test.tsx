import "../mealDevice";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { RefreshControl } from "react-native";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import CoachMeals from "../../app/coach-meals";
import { AuthGate } from "../../src/auth/AuthGate";
import { size } from "../../src/theme";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

afterEach(restoreViewport);
const dailyTotals = { protein: 25, carb: 50, fat: 10, calories: 390 };
const summary = {
  id: "a".repeat(24), clientId: "b".repeat(24), clientName: "Bảo Anh", dateKey: "2026-12-18",
  submittedAt: "2026-12-18T12:04:00.000Z", meals: ["Bún riêu", "Cơm"], isRead: false,
};
const photoId = "c".repeat(24);
const listed = { ...summary, dailyTotals, photos: [{ id: photoId, name: "Bún riêu", url: "https://media.invalid/feed" }] };
const feed = { items: [listed], total: 1, unread: 1, page: 1, limit: 20 };
const detail = {
  ...summary, dailyTotals, target: null, canReadComments: true,
  entries: [
    { name: "Bún riêu", description: "Nhiều rau sống", foods: [], photoId, recordedAt: summary.submittedAt, calories: null },
    { name: "Cơm", description: "", foods: [{ label: "Cá kho", amountGrams: 120, nutrition: dailyTotals }], recordedAt: null, calories: 390 },
  ],
};
const target = "/coach-meals/" + summary.id;
const thread = { items: [], canComment: true, pagination: { page: 1, limit: 20, total: 0 } };
const sent = {
  id: "d".repeat(24), actorRole: "trainer", isMine: true, body: "Đủ chất rồi!",
  status: "visible", createdAt: summary.submittedAt, editedAt: null,
};
const label = /Xem bữa ăn của Bảo Anh/;

async function mount(override?: (path: string, method: string, body: unknown) => unknown) {
  const context = coachMember({ ...trainer, mealFeedEnabled: true });
  context.fetchImpl.mockImplementation((path, method, body) => {
    const custom = override?.(path, method, body);
    if (custom) return custom;
    if (path.startsWith("/coach-meals?")) return ok(feed);
    if (path === target) return ok(detail);
    if (path.startsWith(target + "/comments?")) return ok(thread);
    if (path === target + "/photos/" + photoId + "/url") {
      return ok({ url: "https://media.invalid/photo", expiresInSeconds: 300 });
    }
    throw new Error("Đường dẫn ngoài kịch bản");
  });
  await render(<AuthGate session={context.session}><CoachMeals /></AuthGate>);
  return context;
}

async function refresh() {
  const control = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await control.latestRef.props.onRefresh?.(); });
}

it.each(screenWidths)("danh sách, ảnh riêng tư và khẩu phần ở %i px", async width => {
  setViewport(width);
  const { fetchImpl } = await mount();
  // Khi cache Jest trống, React Native nạp thêm module ở lần mở danh sách và ảnh đầu tiên.
  const card = await waitFor(() => screen.getByLabelText(label), { timeout: 10_000 });
  expect(card).toHaveStyle({ minHeight: size.touch });
  expect(card).toHaveAccessibleName(/18\/12\/2026, Chưa xem, Bún riêu, Cơm, 390 kcal, đạm 25 g/);
  expect(screen.getByText("390 kcal, đạm 25 g")).toBeVisible();
  expect(screen.getByText("Chưa xem")).toBeVisible();
  await fireEvent.press(card);
  const photo = await waitFor(() => screen.getByLabelText("Xem ảnh Bún riêu"), { timeout: 10_000 });
  expect(screen.getByText("Nhiều rau sống")).toBeVisible();
  expect(screen.getByText(/120 g Cá kho/)).toBeVisible();
  expect(screen.getAllByText("390 kcal")).toHaveLength(2);
  expect(await screen.findByLabelText("Gửi nhận xét")).toBeDisabled();
  await fireEvent.press(photo);
  const closePhoto = await screen.findByLabelText("Đóng ảnh");
  expect(closePhoto.parent?.parent).toHaveStyle({ width: "100%", maxWidth: 620, alignSelf: "center" });
  await fireEvent.press(closePhoto);
  await fireEvent.press(screen.getByLabelText("Quay lại danh sách bữa ăn"));
  expect(await screen.findByLabelText(label)).toBeVisible();
  expect(fetchImpl.mock.calls.some(([path]) => path.startsWith("/meal-photos/"))).toBe(false);
}, 30_000);

it("chờ tải, thử lại, trang trống, kéo làm mới và lọc theo ngày, khách", async () => {
  const first = pending<Response>();
  const list = jest.fn().mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(ok({ ...feed, items: [], total: 0 })).mockReturnValue(ok(feed));
  await mount(path => path.startsWith("/coach-meals?") && list(path));
  expect(await screen.findByText("Đang tải bữa ăn khách…")).toBeVisible();
  await act(async () => first.resolve(fail(503, "UNAVAILABLE", "Chưa tải được bữa ăn.")));
  await fireEvent.press(await screen.findByLabelText("Thử lại"));
  expect(await screen.findByText("Chưa có báo cáo bữa ăn.")).toBeVisible();
  await refresh();
  await fireEvent.press(await screen.findByLabelText(label));
  await fireEvent.press(await screen.findByLabelText("Chỉ xem bữa ăn của Bảo Anh"));
  await waitFor(() => expect(list).toHaveBeenCalledWith(expect.stringContaining("clientId=" + summary.clientId)));
  await fireEvent.press(screen.getByLabelText("Chọn ngày"));
  const input = screen.getByLabelText("Ngày (ngày/tháng/năm)");
  await fireEvent.changeText(input, "31022026");
  expect(screen.getByLabelText("Lọc theo ngày")).toBeDisabled();
  await fireEvent.changeText(input, "18122026");
  await fireEvent.press(screen.getByLabelText("Lọc theo ngày"));
  await waitFor(() => expect(list).toHaveBeenCalledWith(expect.stringContaining("dateKey=2026-12-18")));
  await fireEvent.press(screen.getByLabelText("Xóa bộ lọc"));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith("/coach-meals?page=1&limit=20"));
  await fireEvent.press(await screen.findByLabelText("Chưa xem, 1"));
  await waitFor(() => expect(list).toHaveBeenLastCalledWith("/coach-meals?page=1&limit=20&unread=1"));
  await fireEvent.press(screen.getByLabelText("Tất cả"));
});

it("giữ nháp và mã gửi khi mất mạng, chặn bấm lặp và làm mới luồng sau thành công", async () => {
  const slow = pending<Response>();
  const write = jest.fn().mockReturnValueOnce(slow.promise).mockReturnValueOnce(ok(sent));
  const read = jest.fn().mockReturnValueOnce(ok(thread)).mockReturnValue(ok({ ...thread, items: [sent] }));
  await mount((path, method, body) => {
    if (path === target + "/comments" && method === "POST") return write(body);
    if (path.startsWith(target + "/comments?")) return read();
  });
  await fireEvent.press(await screen.findByLabelText(label));
  const field = await screen.findByLabelText("Viết nhận xét");
  await fireEvent.press(screen.getByLabelText("Thêm rau"));
  await fireEvent.press(screen.getByLabelText("Bớt tinh bột"));
  await fireEvent.press(screen.getByLabelText("Thêm rau"));
  expect(field).toHaveDisplayValue("Thêm rau. Bớt tinh bột");
  await fireEvent.changeText(field, "  Đủ chất rồi! ");
  const button = screen.getByLabelText("Gửi nhận xét");
  await fireEvent.press(button);
  await fireEvent.press(button);
  await waitFor(() => expect(screen.getByLabelText("Gửi nhận xét")).toBeDisabled());
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  await act(async () => slow.resolve(fail(503, "UNAVAILABLE", "Chưa gửi được.")));
  expect(await screen.findByText("Chưa gửi được.")).toBeVisible();
  expect(screen.getByLabelText("Viết nhận xét")).toHaveDisplayValue("  Đủ chất rồi! ");
  await fireEvent.press(screen.getByLabelText("Gửi nhận xét"));
  expect(await screen.findByText("Đủ chất rồi!")).toBeVisible();
  expect(write.mock.calls[0][0]).toEqual({ body: sent.body, requestId: expect.stringMatching(/^[a-f0-9-]{36}$/) });
  expect(write.mock.calls[1][0]).toEqual(write.mock.calls[0][0]);
  expect(screen.getByLabelText("Viết nhận xét")).toHaveDisplayValue("");
  expect(screen.queryByLabelText("Sửa trả lời")).toBeNull();
});

it("chỉ đánh dấu thông báo khi bấm, ẩn luồng khi người xem chỉ được đọc báo cáo", async () => {
  let isRead = false;
  const { fetchImpl } = await mount((path, method) => {
    if (path === target) return ok({ ...detail, canReadComments: false, isRead });
    if (path === target + "/read" && method === "POST") {
      isRead = true;
      return ok({ isRead });
    }
  });
  await fireEvent.press(await screen.findByLabelText(label));
  const mark = await screen.findByLabelText("Đánh dấu đã xem");
  expect(isRead).toBe(false);
  await fireEvent.press(mark);
  expect(await screen.findByText("Bạn đã xem ngày này")).toBeVisible();
  expect(fetchImpl.mock.calls.every(([path]) => !path.includes("/comments"))).toBe(true);
  expect(screen.queryByLabelText("Viết nhận xét")).toBeNull();
});

it("ẩn dữ liệu và ảnh khi mất quyền giữa hai lần tải, giữ nháp khi mạng lỗi tạm thời", async () => {
  const reload = jest.fn().mockReturnValueOnce(ok({ ...detail, isRead: null }))
    .mockReturnValueOnce(fail(503, "UNAVAILABLE", "Chưa làm mới được."))
    .mockReturnValueOnce(fail(404, "COACH_MEAL_NOT_FOUND", "Không tìm thấy báo cáo."));
  await mount(path => path === target && reload());
  await fireEvent.press(await screen.findByLabelText(label));
  await fireEvent.changeText(await screen.findByLabelText("Viết nhận xét"), "Chờ gửi");
  expect(screen.queryByLabelText("Đánh dấu đã xem")).toBeNull();
  await refresh();
  expect(await screen.findByText(/^Chưa tải được bản mới\. Đây là bữa ăn của khách tải lúc /)).toBeVisible();
  expect(screen.getByLabelText("Viết nhận xét")).toHaveDisplayValue("Chờ gửi");
  await refresh();
  expect(await screen.findByText("Không tìm thấy báo cáo.")).toBeVisible();
  expect(screen.queryByText(summary.clientName)).toBeNull();
  expect(screen.queryByText("Nhiều rau sống")).toBeNull();
  expect(screen.queryByLabelText("Xem ảnh Bún riêu")).toBeNull();
  expect(screen.queryByLabelText("Viết nhận xét")).toBeNull();
});

it("tải lại quyền khi cờ bị tắt giữa phiên", async () => {
  const list = jest.fn().mockResolvedValueOnce(ok(feed))
    .mockResolvedValueOnce(fail(403, "APP_COACH_MEAL_FEED_DISABLED", "Tính năng đang tạm dừng."));
  const { capabilities } = await mount(() => list());
  expect(await screen.findByLabelText(label)).toBeVisible();
  capabilities.mockResolvedValueOnce(ok(trainer));
  await refresh();
  await waitFor(() => expect(capabilities).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByText("Bữa ăn khách")).toBeNull());
  expect(screen.queryByLabelText(label)).toBeNull();
});

it("đổi nội dung sau khi gửi lỗi dùng mã mới, nhận xét bị khoá vẫn đọc được", async () => {
  const write = jest.fn().mockReturnValueOnce(fail(400, "COMMENT_TEXT_ONLY", "Chỉ nhận văn bản."))
    .mockReturnValueOnce(ok(sent));
  const read = jest.fn().mockReturnValueOnce(ok(thread))
    .mockReturnValue(ok({ ...thread, canComment: false, items: [{ ...sent, actorRole: "user", isMine: false }] }));
  await mount((path, method, body) => {
    if (path === target + "/comments" && method === "POST") return write(body);
    if (path.startsWith(target + "/comments?")) return read();
  });
  await fireEvent.press(await screen.findByLabelText(label));
  await fireEvent.changeText(await screen.findByLabelText("Viết nhận xét"), "www.example.invalid");
  await fireEvent.press(screen.getByLabelText("Gửi nhận xét"));
  expect(await screen.findByText("Chỉ nhận văn bản.")).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText("Viết nhận xét"), sent.body);
  await fireEvent.press(screen.getByLabelText("Gửi nhận xét"));
  expect(await screen.findByText("Tạm dừng gửi nhận xét.")).toBeVisible();
  expect(screen.getByText("Khách hàng")).toBeVisible();
  expect(screen.queryByLabelText("Gửi nhận xét")).toBeNull();
  expect(write.mock.calls[1][0].requestId).not.toBe(write.mock.calls[0][0].requestId);
});
