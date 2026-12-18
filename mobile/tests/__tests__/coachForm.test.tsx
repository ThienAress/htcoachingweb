import "../mealDevice";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Dimensions, RefreshControl } from "react-native";
import Coach from "../../app/coach";
import { AuthGate } from "../../src/auth/AuthGate";
import { size } from "../../src/theme";
import { checkin, coachMember, order, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

const original = Dimensions.get("window");
const originalScreen = Dimensions.get("screen");
afterEach(() => Dimensions.set({ window: original, screen: originalScreen }));

async function open(list = [order]) {
  const context = coachMember();
  context.fetchImpl.mockResolvedValueOnce(ok(list));
  await render(<AuthGate session={context.session}><Coach /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/Check-in cho Bảo Anh/));
  return context.fetchImpl;
}

it.each([360, 390, 420])("chọn gói ở %i px, đổi ngày giờ và chọn nhiều nhóm cơ", async width => {
  Dimensions.set({ window: { ...original, width }, screen: { ...originalScreen, width } });
  const fetchImpl = await open();
  expect(screen.getAllByText(/Cá nhân 12 buổi · còn 4 buổi/)).toHaveLength(2);
  expect(screen.getByLabelText("Tiếp tục")).toBeDisabled();
  for (const group of ["Ngực", "Lưng", "Chân", "Vai", "Tay", "Bụng", "Cardio", "Boxing"]) {
    expect(screen.getByLabelText(group)).toHaveStyle({ minHeight: size.touch, flexBasis: "28%" });
  }
  await fireEvent.press(screen.getByLabelText("Ngực"));
  await fireEvent.press(screen.getByLabelText("Lưng"));
  await fireEvent.press(screen.getByLabelText("Đổi thời gian"));
  const year = new Date().getUTCFullYear() + 1;
  await fireEvent.changeText(screen.getByLabelText("Ngày (ngày/tháng/năm)"), "3102" + year);
  expect(screen.getByLabelText("Tiếp tục")).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Ngày (ngày/tháng/năm)"), "1502" + year);
  await fireEvent.changeText(screen.getByLabelText("Giờ (giờ:phút)"), "2501");
  expect(screen.getByLabelText("Tiếp tục")).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Giờ (giờ:phút)"), "0701");
  await fireEvent.press(screen.getByLabelText("Tiếp tục"));
  expect(screen.getByText(/trừ 1 buổi/)).toBeVisible();
  expect(screen.getByText("Ngực, Lưng")).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  fetchImpl.mockResolvedValueOnce(ok({ checkin, idempotentReplay: false })).mockResolvedValueOnce(ok([]));
  await fireEvent.press(screen.getByLabelText("Xác nhận check-in"));
  expect(await screen.findByText(/Đã check-in cho Bảo Anh · còn 3 buổi/)).toBeVisible();
  expect(fetchImpl.mock.calls[1]![2]).toMatchObject({
    time: year + "-02-15T00:01:00.000Z", muscle: "Ngực, Lưng", orderId: order.id,
  });
  expect(screen.queryByText(new RegExp(order.id))).toBeNull();
  await fireEvent.press(screen.getByLabelText("Sửa"));
  expect(screen.getByLabelText("Nhóm cơ")).toHaveDisplayValue(checkin.muscle);
});

it("đang gửi chỉ trừ một lần, lỗi mạng giữ cả ghi chú và mã yêu cầu để thử lại thủ công", async () => {
  const fetchImpl = await open();
  const reply = pending<Response>();
  fetchImpl.mockReturnValueOnce(reply.promise).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(ok({ checkin, idempotentReplay: true })).mockResolvedValueOnce(ok([]));
  await fireEvent.press(screen.getByLabelText("Ngực"));
  await fireEvent.changeText(screen.getByLabelText("Ghi chú"), checkin.note);
  await fireEvent.press(screen.getByLabelText("Tiếp tục"));
  const confirm = screen.getByLabelText("Xác nhận check-in");
  await fireEvent.press(confirm);
  await fireEvent.press(confirm);
  expect(await screen.findByLabelText("Đang lưu…")).toBeDisabled();
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  await act(async () => reply.resolve(fail(503, "UNAVAILABLE", "Chưa lưu được.")));
  expect(await screen.findByText("Chưa lưu được.")).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Thử lại"));
  expect(await screen.findByText(/Chưa kết nối được/)).toBeVisible();
  expect(screen.getByText(checkin.note)).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(3);
  await fireEvent.press(screen.getByLabelText("Thử lại"));
  expect(await screen.findByText(/còn 3 buổi/)).toBeVisible();
  const payload = fetchImpl.mock.calls[1]![2];
  expect(payload.clientRequestId).toMatch(/^[a-f0-9-]{36}$/);
  expect(payload.note).toBe(checkin.note);
  expect(fetchImpl.mock.calls[2]![2]).toEqual(payload);
  expect(fetchImpl.mock.calls[3]![2]).toEqual(payload);
  expect(fetchImpl.mock.calls[4]![0]).toBe("/orders/checkin-options");
});

it("khóa gói vừa lưu khi danh sách chưa cập nhật và phát mã mới cho buổi tiếp theo", async () => {
  const fetchImpl = await open();
  const refresh = pending<Response>();
  fetchImpl.mockResolvedValueOnce(ok({ checkin, idempotentReplay: false })).mockReturnValueOnce(refresh.promise);
  await fireEvent.press(screen.getByLabelText("Chân"));
  await fireEvent.press(screen.getByLabelText("Tiếp tục"));
  await fireEvent.press(screen.getByLabelText("Xác nhận check-in"));
  await screen.findByLabelText("Sửa");
  expect(screen.getByLabelText(/Check-in cho Bảo Anh/)).toBeDisabled();
  await act(async () => refresh.resolve(ok([{ ...order, sessions: 3, checkedInTodayAt: checkin.time }])));
  await fireEvent.press(await screen.findByLabelText(/đã check-in hôm nay/));
  await fireEvent.press(screen.getByLabelText("Vai"));
  await fireEvent.press(screen.getByLabelText("Tiếp tục"));
  fetchImpl.mockResolvedValueOnce(ok({ checkin: { ...checkin, remainingSessions: 2 }, idempotentReplay: false }))
    .mockResolvedValueOnce(ok([]));
  await fireEvent.press(screen.getByLabelText("Vẫn check-in"));
  expect(await screen.findByText(/Đã check-in cho Bảo Anh · còn 2 buổi/)).toBeVisible();
  expect(fetchImpl.mock.calls[3]![2].clientRequestId).not.toBe(fetchImpl.mock.calls[1]![2].clientRequestId);
});

it("cảnh báo buổi cuối và lần thứ hai, gói hết buổi thì tải lại danh sách", async () => {
  const fetchImpl = await open([{ ...order, sessions: 1, checkedInTodayAt: new Date().toISOString() }]);
  expect(screen.getByText(/buổi cuối của gói/)).toBeVisible();
  expect(screen.getByText(/đã check-in lúc/)).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Boxing"));
  await fireEvent.press(screen.getByLabelText("Tiếp tục"));
  const reason = "Đơn hàng chưa được xác nhận hoặc đã hết buổi tập vui lòng liên hệ Admin";
  fetchImpl.mockResolvedValueOnce(fail(400, "CHECKIN_ORDER_UNAVAILABLE", reason)).mockResolvedValueOnce(ok([]));
  await fireEvent.press(screen.getByLabelText("Check-in buổi cuối"));
  expect(await screen.findByText(reason)).toBeVisible();
  expect(screen.queryByLabelText("Thử lại")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Đã hiểu"));
  expect(await screen.findByText("Chưa có khách để check-in")).toBeVisible();
});

it("tìm gói, xử lý kết quả rỗng, lỗi và chuyển về màn hướng dẫn ngay khi tắt cờ", async () => {
  const { session, fetchImpl, capabilities } = coachMember();
  fetchImpl.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(ok([]))
    .mockResolvedValueOnce(ok([order])).mockResolvedValueOnce(fail(403, "APP_CHECKIN_DISABLED"));
  await render(<AuthGate session={session}><Coach /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText("Thử lại"));
  expect(await screen.findByText("Chưa có khách để check-in")).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText("Tìm khách theo tên hoặc email"), "  Anh ");
  await waitFor(() => expect(screen.getByLabelText(/Check-in cho Bảo Anh/)).toBeVisible());
  expect(fetchImpl.mock.calls[2]![0]).toBe("/orders/checkin-options?search=Anh");
  capabilities.mockResolvedValueOnce(ok({ ...trainer, checkinEnabled: false }));
  const refresh = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await refresh.latestRef.props.onRefresh?.(); });
  expect(await screen.findByText("Tài khoản này làm việc trên web")).toBeVisible();
  expect(screen.queryByText(order.name)).toBeNull();
});
