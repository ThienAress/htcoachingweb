import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Account from "../../../app/account";
import { member } from "../../../tests/customerFixtures";
import { devices, fail, ok, pending } from "../../../tests/fixtures";
import { ApiError } from "../../api/client";
import { AuthGate } from "../../auth/AuthGate";
import { pickPhoto, removeTemporary } from "../../meals/pickPhoto";

jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
jest.mock("../../auth/providers", () => ({}));
jest.mock("../../meals/pickPhoto", () => ({ pickPhoto: jest.fn(), removeTemporary: jest.fn() }));
const mockOffline = jest.fn(() => false);
jest.mock("../../ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const pick = pickPhoto as jest.Mock;
const file = "file:///cache/me.jpg";
const avatar = "https://media.invalid/me.jpg";

async function open() {
  const { session, fetchImpl } = member();
  const training = jest.spyOn(session.customer, "training");
  jest.spyOn(session.customer, "packages").mockResolvedValue({ training: [], fitness: [], coach: [] });
  jest.spyOn(session.customer, "notifications").mockResolvedValue({
    items: [], unreadCount: 1, pagination: { page: 1, limit: 20, total: 1 },
  });
  fetchImpl.mockResolvedValue(ok({ sessions: devices }));
  await render(<AuthGate session={session}><Account /></AuthGate>);
  await screen.findByText("1 thông báo chưa đọc");
  expect(await screen.findByText("2 thiết bị")).toBeVisible();
  return { session, fetchImpl, training };
}

const uploads = (fetchImpl: jest.Mock) => fetchImpl.mock.calls.filter(([url]) => String(url).endsWith("/me/avatar"));

beforeEach(() => {
  jest.clearAllMocks();
  mockOffline.mockReturnValue(false);
});

it("Tài khoản chỉ có phần cài đặt, không lặp lại gói tập", async () => {
  const { training } = await open();
  expect(screen.queryByText(/buổi còn lại|[Gg]ói đang tập/)).toBeNull();
  expect(training).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Đổi ảnh đại diện")).toBeVisible();
});

it.each([["Chọn từ thư viện", "library"], ["Chụp ảnh mới", "camera"]])("%s: gửi một lần, đổi ảnh ngay và dọn tệp tạm", async (label, source) => {
  const { session, fetchImpl } = await open();
  await fireEvent.press(screen.getByLabelText("Đổi ảnh đại diện"));
  const reply = pending<Response>();
  fetchImpl.mockReturnValueOnce(reply.promise);
  pick.mockResolvedValue(file);
  await fireEvent.press(screen.getByRole("button", { name: label }));
  await fireEvent.press(screen.getByRole("button", { name: label }));
  await waitFor(() => expect(uploads(fetchImpl)).toHaveLength(1));
  expect(pick.mock.calls).toEqual([[source, true]]);
  expect(uploads(fetchImpl)[0][1]).toMatchObject({ method: "PUT", credentials: "omit" });
  expect(uploads(fetchImpl)[0][1].headers).not.toHaveProperty("Idempotency-Key");
  for (const name of ["Chọn từ thư viện", "Chụp ảnh mới"]) expect(screen.getByRole("button", { name })).toBeDisabled();
  reply.resolve(ok({ avatar }));
  expect(await screen.findByText("Đã đổi ảnh đại diện.")).toBeVisible();
  expect(session.snapshot()).toMatchObject({ phase: "active", profile: { avatar, name: "An" } });
  expect(removeTemporary).toHaveBeenCalledWith(file);
  await fireEvent.press(screen.getByLabelText("Quay lại"));
  expect(await screen.findByLabelText("Đổi ảnh đại diện")).toBeVisible();
});

it("huỷ chọn thì im lặng, lỗi thì giữ ảnh cũ và cho thử lại", async () => {
  const { session, fetchImpl } = await open();
  await fireEvent.press(screen.getByLabelText("Đổi ảnh đại diện"));
  const press = () => fireEvent.press(screen.getByRole("button", { name: "Chọn từ thư viện" }));
  pick.mockResolvedValueOnce(undefined);
  await press();
  await waitFor(() => expect(screen.getByRole("button", { name: "Chọn từ thư viện" })).toBeEnabled());
  expect(uploads(fetchImpl)).toHaveLength(0);
  pick.mockRejectedValueOnce(new Error("native"));
  await press();
  expect(await screen.findByText("Không đọc được ảnh. Hãy chọn lại ảnh khác.")).toBeVisible();
  pick.mockRejectedValueOnce(new ApiError("Hãy cho phép dùng máy ảnh."));
  await press();
  expect(await screen.findByText("Hãy cho phép dùng máy ảnh.")).toBeVisible();
  pick.mockResolvedValue(file);
  fetchImpl.mockResolvedValueOnce(fail(400, "INVALID_AVATAR", "Ảnh chưa hợp lệ."));
  await press();
  expect(await screen.findByText("Ảnh chưa hợp lệ.")).toBeVisible();
  expect(session.snapshot()).toMatchObject({ profile: { avatar: "" } });
  fetchImpl.mockResolvedValueOnce(ok({ avatar }));
  await press();
  expect(await screen.findByText("Đã đổi ảnh đại diện.")).toBeVisible();
  expect(screen.queryByText("Ảnh chưa hợp lệ.")).toBeNull();
});

it("mất mạng thì khoá hai nút và nói rõ lý do", async () => {
  await open();
  mockOffline.mockReturnValue(true);
  await fireEvent.press(screen.getByLabelText("Đổi ảnh đại diện"));
  expect(screen.getByText("Đang mất mạng. Hãy kết nối lại để đổi ảnh.")).toBeVisible();
  for (const name of ["Chọn từ thư viện", "Chụp ảnh mới"]) expect(screen.getByRole("button", { name })).toBeDisabled();
});
