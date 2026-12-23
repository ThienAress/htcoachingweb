import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { createHash } from "node:crypto";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { ApiError } from "../../api/client";
import { LoginScreen, SignInActions } from "../LoginScreen";
import { googleCredentials } from "../providers";

const apiUrl = "https://staging.example.invalid";
const redirect = "exp://192.168.1.2:8081/--/";
const code = "c".repeat(43);
const back = redirect + "?login_code=" + code;

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { apiUrl: "https://staging.example.invalid", browserLogin: true } } },
}));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: jest.fn(async () => true) }));
jest.mock("../providers", () => ({ appleCredentials: jest.fn(), googleCredentials: jest.fn() }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  CryptoEncoding: { BASE64: "base64" },
  getRandomBytesAsync: async (size: number) => new Uint8Array(size).fill(251),
  digestStringAsync: async (_: string, value: string) =>
    jest.requireActual("node:crypto").createHash("sha256").update(value).digest("base64"),
}));
jest.mock("expo-linking", () => ({
  createURL: jest.fn(() => "exp://192.168.1.2:8081/--/"),
  openURL: jest.fn(async () => true),
  getInitialURL: jest.fn(async () => null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));

let saved: string | null;
beforeEach(() => {
  saved = null;
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async () => saved);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (_, value) => { saved = value; });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async () => { saved = null; });
});

/** Trình duyệt mở lại app bằng liên kết. */
const comeBack = (url: string) => act(async () => {
  for (const [, listener] of jest.mocked(Linking.addEventListener).mock.calls) listener({ url });
});

it("mở Google trong trình duyệt, chỉ gửi mã băm, rồi đổi mã quay về đúng một lần", async () => {
  const login = jest.fn().mockResolvedValue(undefined);
  await render(<LoginScreen session={{ login }} />);
  expect(screen.queryByLabelText("Tiếp tục với Apple")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Tiếp tục với Google"));
  expect(await screen.findByText("Đăng nhập trong trình duyệt, rồi bấm “Mở lại app HT Coaching”.")).toBeVisible();

  const opened = new URL(jest.mocked(Linking.openURL).mock.calls[0]![0]);
  const verifier = saved!;
  expect(verifier).toMatch(/^[0-9a-f]{64}$/);
  expect(opened.origin + opened.pathname).toBe(apiUrl + "/api/auth/google/app");
  expect(Object.fromEntries(opened.searchParams)).toEqual({
    redirect, challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  expect(opened.href).not.toContain(verifier);
  expect(login).not.toHaveBeenCalled();

  await comeBack(back);
  await comeBack(back);
  expect(login.mock.calls).toEqual([[{ provider: "browser", body: { code, codeVerifier: verifier, clientType: "ios" } }]]);
  expect(saved).toBeNull();
  expect(googleCredentials).not.toHaveBeenCalled();
});

it("Expo Go nạp lại app thì đăng nhập tiếp từ liên kết đã mở app", async () => {
  saved = "v".repeat(64);
  jest.mocked(Linking.getInitialURL).mockResolvedValueOnce(back);
  const login = jest.fn().mockResolvedValue(undefined);
  await render(<LoginScreen session={{ login }} />);
  await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
  expect(login).toHaveBeenCalledWith({ provider: "browser", body: { code, codeVerifier: "v".repeat(64), clientType: "ios" } });
});

it("nhận mã kể cả khi trình duyệt quay về trước lúc lệnh mở báo xong", async () => {
  let opened: (value: true) => void = () => undefined;
  jest.mocked(Linking.openURL).mockReturnValueOnce(new Promise(resolve => { opened = resolve; }));
  const login = jest.fn().mockResolvedValue(undefined);
  await render(<LoginScreen session={{ login }} />);
  await fireEvent.press(screen.getByLabelText("Tiếp tục với Google"));
  await waitFor(() => expect(Linking.openURL).toHaveBeenCalledTimes(1));
  await comeBack(back);
  expect(login).toHaveBeenCalledTimes(1);
  await act(async () => opened(true));
});

it("bỏ qua liên kết lạ khi app không chờ đăng nhập hoặc mã sai dạng", async () => {
  const login = jest.fn();
  await render(<LoginScreen session={{ login }} />);
  await comeBack(back);
  saved = "v".repeat(64);
  for (const url of [redirect, back + "a", redirect + "?login_code=", redirect + "?other=" + code]) await comeBack(url);
  expect(login).not.toHaveBeenCalled();
  expect(saved).not.toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("báo lỗi dễ hiểu khi mã hết hạn hoặc không mở được trình duyệt, bấm lại được", async () => {
  const expired = "Lượt đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  const login = jest.fn().mockRejectedValue(new ApiError(expired, 401, "LOGIN_CODE_INVALID"));
  await render(<LoginScreen session={{ login }} />);
  saved = "v".repeat(64);
  await comeBack(back);
  expect(await screen.findByText(expired)).toBeVisible();
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error("no handler"));
  await fireEvent.press(screen.getByLabelText("Tiếp tục với Google"));
  expect(await screen.findByText("Chưa mở được trình duyệt. Vui lòng thử lại.")).toBeVisible();
  expect(screen.queryByText(expired)).toBeNull();
  expect(screen.getByLabelText("Tiếp tục với Google")).toBeEnabled();
});

it("chưa xác nhận quản trị viên qua trình duyệt, nói rõ cách làm trên web", async () => {
  await render(<SignInActions adminSession={{ adminSessionId: jest.fn() }} onLogin={jest.fn()} />);
  expect(screen.getByText("Bản thử chưa xác nhận được quản trị viên. Hãy xóa check-in này trên web.")).toBeVisible();
  expect(screen.queryByLabelText("Tiếp tục với Google")).toBeNull();
  expect(Linking.getInitialURL).not.toHaveBeenCalled();
});
