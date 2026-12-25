import Constants from "expo-constants";
import { useState } from "react";
import { Linking } from "react-native";

export const supportEmail = "hoangthiengym99@gmail.com";
export const supportPhone = "0934 215 227";

/** Bản thử đi với API thử thì mở web thử, để trang mới xem được trước khi lên web thật. */
export function privacyUrl() {
  const testing = String(Constants.expoConfig?.extra?.apiUrl ?? "").startsWith("https://htcoachingweb-staging.");
  return (testing ? "https://staging--htcoachingweb.netlify.app" : "https://htcoachingweb.io.vn") + "/quyen-rieng-tu/";
}

/** Mở một địa chỉ ngoài app; không mở được thì trả lại câu báo để màn hiện cách khác. */
export function useOutsideLink() {
  const [problem, setProblem] = useState("");
  function open(url: string, fallback: string) {
    setProblem("");
    void Linking.openURL(url).catch(() => setProblem(fallback));
  }
  return { problem, open };
}

export const privacyProblem = "Chưa mở được trang Quyền riêng tư. Hãy mở htcoachingweb.io.vn/quyen-rieng-tu bằng trình duyệt.";
