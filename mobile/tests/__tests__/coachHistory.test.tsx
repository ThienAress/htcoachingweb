import "../mealDevice";
import { randomUUID } from "node:crypto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { RefreshControl } from "react-native";
import History from "../../app/coach-history";
import { AuthGate } from "../../src/auth/AuthGate";
import { googleCredentials } from "../../src/auth/providers";
import { administrator, checkin, coachMember, credentials, history, trainer } from "../coachFixtures";
import { devices, fail, ok, pending } from "../fixtures";

jest.mock("../../src/auth/providers", () => ({ googleCredentials: jest.fn() }));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));

const empty = { items: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } };
const press = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));

async function open(rights = trainer) {
  const context = coachMember(rights);
  context.fetchImpl.mockResolvedValueOnce(ok(history));
  await render(<AuthGate session={context.session}><History /></AuthGate>);
  await press(/Xem check-in của Bảo Anh/);
  return context;
}

it.each([trainer, administrator])("sửa buổi tập, giữ lỗi và giới hạn quyền xóa theo tài khoản %j", async rights => {
  const { fetchImpl } = await open(rights);
  expect(screen.getByText(checkin.note)).toBeVisible();
  expect(!!screen.queryByLabelText("Xóa check-in")).toBe(rights.canDelete);
  await press("Sửa check-in");
  expect(screen.getByLabelText("Ghi chú")).toHaveDisplayValue(checkin.note);
  await fireEvent.changeText(screen.getByLabelText("Nhóm cơ"), "  ");
  expect(screen.getByLabelText("Lưu thay đổi")).toBeDisabled();
  const edited = { ...checkin, muscle: "Lưng, Tay", note: "" };
  await fireEvent.changeText(screen.getByLabelText("Nhóm cơ"), edited.muscle);
  await fireEvent.changeText(screen.getByLabelText("Ghi chú"), "");
  fetchImpl.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(ok(edited))
    .mockResolvedValueOnce(ok({ ...history, items: [edited] }));
  await press("Lưu thay đổi");
  expect(await screen.findByText(/Chưa kết nối được/)).toBeVisible();
  expect(screen.getByLabelText("Nhóm cơ")).toHaveDisplayValue(edited.muscle);
  await press("Lưu thay đổi");
  expect(await screen.findByText(/Đã lưu thay đổi check-in của Bảo Anh/)).toBeVisible();
  expect(fetchImpl.mock.calls[2]!.slice(0, 3)).toEqual(["/check-ins/" + checkin.id, "PUT",
    { time: checkin.time, muscle: edited.muscle, note: "" }]);
  expect(await screen.findByText(/Lưng, Tay/)).toBeVisible();
});

it("chỉ xóa sau xác nhận, cho hủy, đăng nhập đúng tài khoản rồi thử lại đúng buổi", async () => {
  const { fetchImpl, store } = await open(administrator);
  const google = jest.mocked(googleCredentials);
  const proof = { idToken: randomUUID(), clientType: "ios" as const, nonce: randomUUID() };
  google.mockResolvedValueOnce(null).mockResolvedValue(proof);
  fetchImpl.mockResolvedValueOnce(fail(403, "REAUTH_REQUIRED"))
    .mockResolvedValueOnce(fail(403, "REAUTH_ACCOUNT_MISMATCH", "Vui lòng dùng đúng tài khoản."))
    .mockResolvedValueOnce(ok(credentials("admin", 2)))
    .mockResolvedValueOnce(ok({ refundedSessions: 1 }))
    .mockResolvedValueOnce(ok(empty));
  await press("Xóa check-in");
  expect(screen.getByText(/hoàn 1 buổi cho khách/)).toBeVisible();
  await press("Giữ lại");
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  await press("Xóa check-in");
  await press("Xác nhận xóa");
  expect(await screen.findByText("Đăng nhập lại để xóa")).toBeVisible();
  await press("Tiếp tục với Google");
  expect(google).toHaveBeenCalledWith(expect.any(String), expect.any(Object), devices[0]!.id);
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  await press("Tiếp tục với Google");
  expect(await screen.findByText("Vui lòng dùng đúng tài khoản.")).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(3);
  await press("Tiếp tục với Google");
  expect(await screen.findByText(/Đã xóa check-in.*được hoàn lại 1 buổi/)).toBeVisible();
  expect(await screen.findByText("Chưa có check-in nào.")).toBeVisible();
  expect(fetchImpl.mock.calls.slice(1, 5).map(call => call.slice(0, 2))).toEqual([
    ["/check-ins/" + checkin.id, "DELETE"], ["/auth/reauthentications", "POST"],
    ["/auth/reauthentications", "POST"], ["/check-ins/" + checkin.id, "DELETE"],
  ]);
  expect(fetchImpl.mock.calls[4]![3].Authorization).toBe("Bearer a2");
  expect(store.save).toHaveBeenLastCalledWith("r2");
});

it("dừng trước khi mở nhà cung cấp nếu thiếu phiên hiện tại", async () => {
  const { fetchImpl, sessions } = await open(administrator);
  fetchImpl.mockResolvedValueOnce(fail(403, "REAUTH_REQUIRED"));
  sessions.mockResolvedValueOnce(ok({ sessions: [devices[1]] }));
  await press("Xóa check-in");
  await press("Xác nhận xóa");
  await press("Tiếp tục với Google");
  expect(await screen.findByText(/Phiên đã hết hạn/)).toBeVisible();
  expect(googleCredentials).not.toHaveBeenCalled();
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it("xác thực còn mới, chặn gửi lặp và không tự thử lại khi mất mạng", async () => {
  const { fetchImpl } = await open(administrator);
  const response = pending<Response>();
  fetchImpl.mockReturnValueOnce(response.promise).mockResolvedValueOnce(ok({ refundedSessions: 1 }))
    .mockResolvedValueOnce(ok(empty));
  await press("Xóa check-in");
  const confirm = await screen.findByLabelText("Xác nhận xóa");
  await fireEvent.press(confirm);
  await fireEvent.press(confirm);
  await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
  await act(async () => response.resolve(fail(503, "UNAVAILABLE", "Chưa xóa được.")));
  expect(await screen.findByText("Chưa xóa được.")).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(2);
  await press("Xác nhận xóa");
  expect(await screen.findByText(/Đã xóa check-in/)).toBeVisible();
  expect(fetchImpl.mock.calls.filter(call => call[1] === "DELETE")).toHaveLength(2);
  expect(screen.queryByText("Đăng nhập lại để xóa")).toBeNull();
});

it("tìm theo tên, lọc tháng, chọn số buổi, đổi trang và kéo để tải lại", async () => {
  const { fetchImpl, session } = coachMember();
  fetchImpl.mockImplementation(async (path: string) => {
    const query = new URLSearchParams(path.split("?")[1]);
    return ok({
      items: [checkin], pagination: { total: 11, totalPages: 3, page: Number(query.get("page")), limit: 5 },
    });
  });
  await render(<AuthGate session={session}><History /></AuthGate>);
  await press("Bộ lọc lịch sử");
  await fireEvent.changeText(screen.getByLabelText("Tìm theo tên khách"), "Bảo");
  await press("Tháng 12");
  await press("2026");
  await press("5 buổi");
  await press("Áp dụng");
  expect(await screen.findByText("Trang 1 / 3")).toBeVisible();
  expect(fetchImpl.mock.calls[1]![0]).toBe("/check-ins?page=1&limit=5&search=B%E1%BA%A3o&month=12&year=2026");
  await press("Trang sau");
  expect(await screen.findByText("Trang 2 / 3")).toBeVisible();
  const refresh = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await refresh.latestRef.props.onRefresh?.(); });
  expect(fetchImpl.mock.calls[3]![0]).toBe(fetchImpl.mock.calls[2]![0]);
  await press("Bộ lọc lịch sử");
  await press("Xóa bộ lọc");
  await waitFor(() => expect(fetchImpl.mock.calls[4]![0]).toBe("/check-ins?page=1&limit=10"));
});
