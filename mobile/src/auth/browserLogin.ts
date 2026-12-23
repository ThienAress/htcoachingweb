import type { BrowserLoginRequest, ClientType } from "@htcoaching/contracts";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { ApiError } from "../api/client";

// Expo Go có thể nạp lại app khi trình duyệt mở liên kết, nên chuỗi đối chiếu nằm trong SecureStore.
const key = "htcoaching.v1.browser-login";
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const urlSafe = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Mở trang Google trong trình duyệt. Chỉ mã băm của chuỗi đối chiếu rời khỏi máy (PKCE). */
export async function openBrowserLogin(apiUrl: string) {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const verifier = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  const challenge = urlSafe(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  }));
  await SecureStore.setItemAsync(key, verifier, options);
  const query = new URLSearchParams({ challenge, redirect: Linking.createURL("/") });
  try {
    await Linking.openURL(apiUrl + "/api/auth/google/app?" + query);
  } catch {
    throw new ApiError("Chưa mở được trình duyệt. Vui lòng thử lại.");
  }
}

/** Đọc mã trong liên kết quay về. Trả null khi app không chờ lượt đăng nhập nào. */
export async function readBrowserLogin(url: string | null, clientType: ClientType): Promise<BrowserLoginRequest | null> {
  const code = url?.match(/[?&]login_code=([\w-]{43})(?:[&#]|$)/)?.[1];
  if (!code) return null;
  const codeVerifier = await SecureStore.getItemAsync(key, options);
  if (!codeVerifier) return null;
  await SecureStore.deleteItemAsync(key, options);
  return { code, codeVerifier, clientType };
}
