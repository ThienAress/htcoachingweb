import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import Account from "../../../app/account";
import { member, preview } from "../../../tests/customerFixtures";
import { devices, fail, ok, pending, tokens } from "../../../tests/fixtures";
import { AuthGate } from "../../auth/AuthGate";

jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: async () => true,
  AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) =>
    jest.requireActual("react").createElement(jest.requireActual("react-native").Pressable, {
      onPress, accessibilityLabel: "Tiếp tục với Apple",
    }),
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { BLACK: 2 },
}));
jest.mock("../../auth/providers", () => ({
  googleCredentials: async () => ({ idToken: jest.requireActual("node:crypto").randomUUID(), clientType: "ios" }),
  appleCredentials: async () => ({
    identityToken: jest.requireActual("node:crypto").randomUUID(), rawNonce: "n", clientType: "ios",
  }),
}));

const originalOS = Platform.OS;
afterEach(() => { Platform.OS = originalOS; });
const noLoss = { ...preview, walletBalance: 0, packages: [], fitnessPlus: null };
const { packages, fitnessPlus } = preview;

async function open(initial = preview) {
  const { session, store, fetchImpl } = member();
  jest.spyOn(session.customer, "training").mockResolvedValue({ packages: [], checkins: [], total: 0 });
  jest.spyOn(session.customer, "packages").mockResolvedValue({ training: [], fitness: [], coach: [] });
  jest.spyOn(session.customer, "notifications").mockResolvedValue({
    items: [], unreadCount: 0, pagination: { page: 1, limit: 20, total: 0 },
  });
  fetchImpl.mockResolvedValueOnce(ok({ sessions: devices })).mockResolvedValueOnce(ok(initial));
  await render(<AuthGate session={session}><Account /></AuthGate>);
  await fireEvent.press(await screen.findByText("Xóa tài khoản"));
  expect(await screen.findByText("Hồ sơ cá nhân")).toBeVisible();
  expect(screen.getByText("Chứng từ thanh toán")).toBeVisible();
  return { store, fetchImpl };
}

it.each(["Google", "Apple"])("đăng nhập lại bằng %s và xác nhận theo bản xem trước mới", async provider => {
  Platform.OS = "ios";
  const { store, fetchImpl } = await open();
  const last = pending<Response>();
  const remove = jest.fn()
    .mockResolvedValueOnce(fail(403, "REAUTH_REQUIRED", "Vui lòng đăng nhập lại."))
    .mockReturnValueOnce(last.promise);
  fetchImpl.mockImplementation((url: string, init: RequestInit) => {
    if (url.endsWith("/auth/" + provider.toLowerCase())) return ok(tokens(2));
    if (url.endsWith("/auth/logout")) return ok({ loggedOut: true });
    if (url.endsWith("/me/deletion-preview")) return ok({ ...preview, walletBalance: 83000 });
    if (url.endsWith("/me") && init.method === "DELETE") return remove(init);
    throw new Error("Ngoài kịch bản");
  });
  expect(screen.getByText(/75\.000/)).toBeVisible();
  expect(screen.getByText(/Nâng cao.*6 buổi/)).toBeVisible();
  expect(screen.getByText(/Gói năm.*13\/04\/2027/)).toBeVisible();
  expect(screen.queryByText("Xóa vĩnh viễn")).toBeNull();
  await fireEvent.press(screen.getByText("Tôi chấp nhận mất các quyền lợi trên"));
  expect(remove).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText("Xóa vĩnh viễn"));
  await fireEvent.press(await screen.findByLabelText("Tiếp tục với " + provider));
  expect(await screen.findByText(/83\.000/)).toBeVisible();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Xóa vĩnh viễn")).toBeNull();
  await fireEvent.press(screen.getByText("Tôi chấp nhận mất các quyền lợi trên"));
  await fireEvent.press(screen.getByText("Xóa vĩnh viễn"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Xóa vĩnh viễn" })).toBeDisabled());
  expect(remove).toHaveBeenLastCalledWith(expect.objectContaining({
    body: JSON.stringify({ confirm: true, acknowledgedLosses: true, seenLosses: { walletBalance: 83000, packages, fitnessPlus } }),
    headers: expect.objectContaining({ Authorization: "Bearer " + tokens(2).accessToken }),
  }));
  last.resolve(ok({ deleted: true }));
  expect(await screen.findByText("Tài khoản đã được xóa.")).toBeVisible();
  expect(screen.getByText("Tiếp tục với Google")).toBeVisible();
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(2);
});

it("phiên cũ yêu cầu đăng nhập lại ngay từ bản xem trước", async () => {
  const { fetchImpl } = await open({ ...noLoss, requiresRecentLogin: true });
  expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
  expect(screen.queryByText("Xóa vĩnh viễn")).toBeNull();
  expect(fetchImpl).toHaveBeenCalledTimes(4);
});

it("lỗi mạng khi xóa giữ kho phiên và cho phép thử lại", async () => {
  const { store, fetchImpl } = await open(noLoss);
  fetchImpl.mockRejectedValueOnce(new TypeError("offline"));
  await fireEvent.press(screen.getByText("Xóa vĩnh viễn"));
  expect(await screen.findByText(/Chưa kết nối được/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Xóa vĩnh viễn" })).toBeEnabled();
  expect(store.clear).not.toHaveBeenCalled();
  expect(fetchImpl).toHaveBeenLastCalledWith(expect.stringContaining("/me"),
    expect.objectContaining({ body: JSON.stringify({
      confirm: true, acknowledgedLosses: false, seenLosses: { walletBalance: 0, packages: [], fitnessPlus: null },
    }) }));
});

it("quyền lợi mới phát sinh bắt buộc xem lại và xác nhận mất mát", async () => {
  const { store, fetchImpl } = await open(noLoss);
  fetchImpl.mockResolvedValueOnce(fail(409, "DELETION_LOSS_NOT_ACKNOWLEDGED"))
    .mockResolvedValueOnce(ok({ ...noLoss, packages: preview.packages }));
  await fireEvent.press(screen.getByText("Xóa vĩnh viễn"));
  expect(await screen.findByText(/Nâng cao.*6 buổi/)).toBeVisible();
  expect(screen.queryByText("Xóa vĩnh viễn")).toBeNull();
  expect(store.clear).not.toHaveBeenCalled();
});

it("thử lại khi mở kho thất bại sau xóa chỉ dọn máy một lần nữa", async () => {
  const { store, fetchImpl } = await open(noLoss);
  store.clear.mockRejectedValueOnce(new Error());
  fetchImpl.mockResolvedValueOnce(ok({ deleted: true }));
  await fireEvent.press(screen.getByText("Xóa vĩnh viễn"));
  await fireEvent.press(await screen.findByText("Thử lại"));
  expect(await screen.findByText("Tài khoản đã được xóa.")).toBeVisible();
  expect(store.clear).toHaveBeenCalledTimes(2);
  expect(fetchImpl).toHaveBeenCalledTimes(5);
});
