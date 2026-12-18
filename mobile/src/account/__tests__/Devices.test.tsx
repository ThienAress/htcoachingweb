import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { devices, pending, profile } from "../../../tests/fixtures";
import { ApiError } from "../../api/client";
import { Devices } from "../Devices";

const confirm = jest.spyOn(Alert, "alert").mockImplementation(() => {});
const listDevices = jest.fn().mockResolvedValue(devices);
const revokeDevice = jest.fn().mockResolvedValue(1);

async function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  await render(
    <QueryClientProvider client={client}>
      <Devices accountId={profile.id} session={{ listDevices, revokeDevice }} />
    </QueryClientProvider>,
  );
}

async function respond(text: string) {
  const buttons = confirm.mock.calls.at(-1)?.[2] as AlertButton[];
  const button = buttons.find(item => item.text === text);
  expect(button).toBeDefined();
  await act(async () => { button?.onPress?.(); });
}

it("đánh dấu máy hiện tại, hiển thị thời gian Việt Nam và chỉ thu hồi thiết bị khác sau xác nhận", async () => {
  await show();
  expect(await screen.findByText("Thiết bị này")).toBeVisible();
  expect(screen.getByText("Thiết bị không xác định")).toBeVisible();
  expect(screen.getByText("Ứng dụng iPhone")).toBeVisible();
  expect(screen.getByText("Trình duyệt web")).toBeVisible();
  expect(screen.getAllByText(/17:15/).length).toBeGreaterThan(0);
  expect(screen.queryByLabelText(/Đăng xuất Thiết bị không xác định/)).toBeNull();
  const single = screen.getByLabelText(/Đăng xuất Máy tính, đăng nhập lúc/);
  await fireEvent.press(single);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(revokeDevice).not.toHaveBeenCalled();
  await respond("Hủy");
  expect(revokeDevice).not.toHaveBeenCalled();
  listDevices.mockResolvedValueOnce([devices[0]]);
  await fireEvent.press(single);
  await respond("Đăng xuất");
  expect(await screen.findByText("Đã đăng xuất 1 thiết bị.")).toBeVisible();
  expect(revokeDevice).toHaveBeenCalledWith(devices[1]?.id);
  expect(listDevices).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(screen.queryByText("Đăng xuất các thiết bị khác")).toBeNull());
});

it("hỏi trước khi đăng xuất hàng loạt, khóa nút trong khi gửi, dùng số lượng máy chủ trả về", async () => {
  const request = pending<number>();
  revokeDevice.mockReturnValueOnce(request.promise);
  await show();
  const bulk = await screen.findByText("Đăng xuất các thiết bị khác");
  await fireEvent.press(bulk);
  expect(confirm.mock.calls[0]?.slice(0, 2)).toEqual([
    "Đăng xuất các thiết bị khác?",
    "Bạn vẫn dùng được tài khoản trên thiết bị này. Các thiết bị khác sẽ cần đăng nhập lại.",
  ]);
  expect(revokeDevice).not.toHaveBeenCalled();
  await respond("Đăng xuất");
  expect(revokeDevice).toHaveBeenCalledWith(null);
  await waitFor(() => expect(screen.getByRole("button", { name: "Đăng xuất các thiết bị khác" })).toBeDisabled());
  expect(screen.getByLabelText(/Đăng xuất Máy tính/)).toBeDisabled();
  await act(async () => request.resolve(2));
  expect(await screen.findByText("Đã đăng xuất 2 thiết bị.")).toBeVisible();
});

it("giữ bản ghi khi server từ chối và hiển thị nguyên thông báo", async () => {
  const message = "Không tìm thấy phiên đăng nhập. Vui lòng tải lại danh sách.";
  revokeDevice.mockRejectedValueOnce(new ApiError(message, 404, "SESSION_NOT_FOUND"));
  await show();
  await fireEvent.press(await screen.findByLabelText(/Đăng xuất Máy tính/));
  await respond("Đăng xuất");
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByLabelText(/Đăng xuất Máy tính/)).toBeEnabled();
});

it("tải, lỗi, thử lại và danh sách trống", async () => {
  const request = pending<never[]>();
  listDevices.mockRejectedValueOnce(new Error()).mockReturnValueOnce(request.promise);
  await show();
  expect(await screen.findByText("Không tải được danh sách thiết bị. Vui lòng thử lại.")).toBeVisible();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Đang tải danh sách thiết bị")).toBeVisible();
  await act(async () => request.resolve([]));
  expect(await screen.findByText("Chưa có thiết bị nào đang đăng nhập.")).toBeVisible();
});
