import { createHash } from "node:crypto";
import * as Apple from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { GoogleOneTapSignIn } from "react-native-nitro-google-signin";
import { ApiError } from "../../api/client";
import { appleCredentials, googleCredentials } from "../providers";

jest.mock("expo-crypto", () => ({
  getRandomBytesAsync: jest.fn(async (n: number) => new Uint8Array(n).fill(8)),
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  CryptoEncoding: { HEX: "hex", BASE64: "base64" },
  digestStringAsync: jest.fn(async (algorithm, text, options) =>
    jest.requireActual("node:crypto").createHash(algorithm).update(text).digest(options.encoding)),
}));
jest.mock("expo-apple-authentication", () => ({
  signInAsync: jest.fn(),
  formatFullName: jest.fn(() => "An"),
  AppleAuthenticationScope: { FULL_NAME: 1, EMAIL: 2 },
}));
jest.mock("react-native-nitro-google-signin", () => ({
  GoogleOneTapSignIn: { configure: jest.fn(), presentExplicitSignIn: jest.fn() },
}));

const clients = { webClientId: "web", iosClientId: "ios" };

it("Apple nhận SHA-256 hex của 32 byte ngẫu nhiên, chỉ máy chủ nhận giá trị gốc", async () => {
  const credential = { identityToken: "a", authorizationCode: "b", fullName: { givenName: "An" } };
  jest.mocked(Apple.signInAsync).mockResolvedValueOnce(credential as Apple.AppleAuthenticationCredential);
  const body = await appleCredentials();
  const raw = "08".repeat(32);
  const hash = createHash("sha256").update(raw).digest("hex");
  expect(Crypto.getRandomBytesAsync).toHaveBeenCalledWith(32);
  expect(Apple.signInAsync).toHaveBeenCalledWith(expect.objectContaining({ nonce: hash }));
  expect(body).toEqual({
    rawNonce: raw, clientType: "ios", fullName: "An", identityToken: "a", authorizationCode: "b",
  });
});

it("Apple không đòi lại tên và mã khi nhà cung cấp không gửi", async () => {
  jest.mocked(Apple.signInAsync).mockResolvedValueOnce({ identityToken: "a" } as Apple.AppleAuthenticationCredential);
  expect(Object.keys((await appleCredentials())!).sort()).toEqual(["clientType", "identityToken", "rawNonce"]);
});

it.each(["ios", "android"] as const)("Google %s chuyển cùng nonce cho SDK và máy chủ", async platform => {
  const result = { type: "success", data: { idToken: "g" } };
  jest.mocked(GoogleOneTapSignIn.presentExplicitSignIn).mockResolvedValueOnce(
    result as Awaited<ReturnType<typeof GoogleOneTapSignIn.presentExplicitSignIn>>,
  );
  const body = await googleCredentials(platform, clients);
  expect(body).toEqual({ idToken: "g", clientType: platform, nonce: expect.stringMatching(/^[a-f0-9]{64}$/) });
  expect(GoogleOneTapSignIn.configure).toHaveBeenCalledWith(expect.objectContaining({
    webClientId: clients.webClientId, nonce: body?.nonce,
  }));
  expect(GoogleOneTapSignIn.presentExplicitSignIn).toHaveBeenCalledTimes(1);
});

it("xác thực lại gắn Google và Apple với đúng phiên quản trị", async () => {
  const sid = "b".repeat(24);
  const expected = createHash("sha256").update("reauth:" + sid).digest("base64url");
  const result = { type: "success", data: { idToken: "g" } };
  jest.mocked(GoogleOneTapSignIn.presentExplicitSignIn).mockResolvedValueOnce(
    result as Awaited<ReturnType<typeof GoogleOneTapSignIn.presentExplicitSignIn>>,
  );
  jest.mocked(Apple.signInAsync).mockResolvedValueOnce({ identityToken: "a" } as Apple.AppleAuthenticationCredential);
  const google = await googleCredentials("android", clients, sid);
  const apple = await appleCredentials(sid);
  expect(google?.nonce).toBe(expected);
  expect(GoogleOneTapSignIn.configure).toHaveBeenCalledWith(expect.objectContaining({ nonce: expected }));
  expect(apple?.rawNonce).toBe(expected);
  expect(Apple.signInAsync).toHaveBeenCalledWith(expect.objectContaining({
    nonce: createHash("sha256").update(expected).digest("hex"),
  }));
  expect(Crypto.getRandomBytesAsync).not.toHaveBeenCalled();
});

it("hủy cả hai nhà cung cấp đều trả về im lặng", async () => {
  jest.mocked(Apple.signInAsync).mockRejectedValueOnce({ code: "ERR_REQUEST_CANCELED" });
  jest.mocked(GoogleOneTapSignIn.presentExplicitSignIn).mockResolvedValueOnce({ type: "cancelled", data: null });
  await expect(appleCredentials()).resolves.toBeNull();
  await expect(googleCredentials("android", clients)).resolves.toBeNull();
});

it("giấu lỗi native và chặn cấu hình thiếu", async () => {
  jest.mocked(Apple.signInAsync).mockRejectedValueOnce(new Error("native failure"));
  await expect(appleCredentials()).rejects.toThrow(ApiError);
  await expect(googleCredentials("ios", {})).rejects.toThrow(ApiError);
  expect(GoogleOneTapSignIn.configure).not.toHaveBeenCalled();
});
