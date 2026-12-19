import type { AppleLoginRequest, ClientType, GoogleLoginRequest } from "@htcoaching/contracts";
import * as Apple from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { GoogleOneTapSignIn } from "react-native-nitro-google-signin";
import { ApiError } from "../api/client";

export type GoogleConfig = { webClientId?: string; iosClientId?: string };

async function randomNonce() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function sha256Hex(value: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value, { encoding: Crypto.CryptoEncoding.HEX });
}

async function reauthenticationNonce(sessionId: string) {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, "reauth:" + sessionId, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function cancelled(error: unknown, code: string) {
  return !!error && typeof error === "object" && "code" in error && error.code === code;
}

export async function googleCredentials(
  clientType: ClientType, { webClientId, iosClientId }: GoogleConfig, sessionId?: string,
): Promise<GoogleLoginRequest | null> {
  if (!webClientId || (clientType === "ios" && !iosClientId)) {
    throw new ApiError("Đăng nhập bằng Google chưa sẵn sàng. Vui lòng liên hệ HT Coaching.");
  }
  try {
    const nonce = sessionId ? await reauthenticationNonce(sessionId) : await sha256Hex(await randomNonce());
    GoogleOneTapSignIn.configure({ webClientId, iosClientId, nonce });
    const result = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (result.type === "cancelled") return null;
    if (result.type === "success" && result.data?.idToken) {
      return { idToken: result.data.idToken, clientType, nonce };
    }
  } catch (error) {
    if (cancelled(error, "SIGN_IN_CANCELLED")) return null;
  }
  throw new ApiError("Chưa đăng nhập được bằng Google. Vui lòng thử lại.");
}

export async function appleCredentials(sessionId?: string): Promise<AppleLoginRequest | null> {
  try {
    const rawNonce = sessionId ? await reauthenticationNonce(sessionId) : await randomNonce();
    const credential = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: await sha256Hex(rawNonce),
    });
    const { identityToken, authorizationCode, fullName } = credential;
    const name = fullName && Apple.formatFullName(fullName).trim();
    if (identityToken) {
      return {
        identityToken,
        rawNonce,
        clientType: "ios",
        ...(authorizationCode && { authorizationCode }),
        ...(name && { fullName: name }),
      };
    }
  } catch (error) {
    if (cancelled(error, "ERR_REQUEST_CANCELED")) return null;
  }
  throw new ApiError("Chưa đăng nhập được bằng Apple. Vui lòng thử lại.");
}
