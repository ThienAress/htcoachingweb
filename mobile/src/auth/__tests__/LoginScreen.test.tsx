import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { ApiError } from "../../api/client";
import { LoginScreen } from "../LoginScreen";
import { appleCredentials, googleCredentials } from "../providers";

jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: jest.fn(async () => true),
  AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) =>
    jest.requireActual("react").createElement(jest.requireActual("react-native").Pressable, {
      onPress, accessibilityLabel: "Tiếp tục với Apple",
    }),
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { BLACK: 2 },
}));
jest.mock("../providers", () => ({
  appleCredentials: jest.fn(),
  googleCredentials: jest.fn(),
}));

const originalOS = Platform.OS;
afterEach(() => { Platform.OS = originalOS; });

it.each([
  [503, "APPLE_SIGN_IN_DISABLED", "Đăng nhập bằng Apple chưa sẵn sàng. Vui lòng dùng cách đăng nhập khác."],
  [422, "APPLE_EMAIL_REQUIRED", "Không nhận được email từ Apple. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản."],
  [409, "ACCOUNT_EXISTS_LINK_REQUIRED", "Email này đã có tài khoản. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản."],
] as const)("iOS hiển thị câu trả lời v1 khi lỗi %i", async (status, code, message) => {
  Platform.OS = "ios";
  const login = jest.fn().mockRejectedValue(new ApiError(message, status, code));
  jest.mocked(appleCredentials).mockResolvedValueOnce({ rawNonce: "n", identityToken: "a", clientType: "ios" });
  await render(<LoginScreen session={{ login }} />);
  await fireEvent.press(await screen.findByLabelText("Tiếp tục với Apple"));
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.queryByText(code)).toBeNull();
  expect(screen.getByLabelText("Tiếp tục với Google")).toBeEnabled();
});

it("Android chỉ có Google, hủy không gọi máy chủ và không báo lỗi", async () => {
  Platform.OS = "android";
  const login = jest.fn();
  jest.mocked(googleCredentials).mockResolvedValueOnce(null);
  await render(<LoginScreen session={{ login }} />);
  expect(screen.queryByLabelText("Tiếp tục với Apple")).toBeNull();
  await fireEvent.press(screen.getByText("Tiếp tục với Google"));
  expect(googleCredentials).toHaveBeenCalledTimes(1);
  expect(login).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).toBeNull();
});
