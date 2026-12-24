import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { userMessage } from "../api/client";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Text } from "../ui/Text";
import { googleMark } from "../ui/welcomeArt";
import { openBrowserLogin, readBrowserLogin } from "./browserLogin";
import type { SignInProps } from "./LoginScreen";

/** Đăng nhập Google qua trình duyệt cho bản thử trong Expo Go, chỉ nối với staging. */
export function BrowserSignIn({ onLogin, onBusyChange, adminSession, onDark }: SignInProps) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState("");
  // Liên kết quay về có thể tới trước khi lệnh mở trình duyệt báo xong, nên hai việc dùng khoá riêng.
  const opening = useRef(false);
  const finishing = useRef(false);

  function fail(error: unknown) {
    setWaiting(false);
    setMessage(userMessage(error));
  }

  async function start() {
    if (opening.current) return;
    opening.current = true;
    setMessage("");
    try {
      await openBrowserLogin(Constants.expoConfig?.extra?.apiUrl ?? "");
      setWaiting(true);
    } catch (error) {
      fail(error);
    } finally {
      opening.current = false;
    }
  }

  const finish = useEffectEvent(async (url: string | null) => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      const body = await readBrowserLogin(url, Platform.OS === "ios" ? "ios" : "android");
      if (!body) return;
      setMessage("");
      setBusy(true);
      onBusyChange?.(true);
      await onLogin({ provider: "browser", body });
    } catch (error) {
      fail(error);
    } finally {
      finishing.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  });
  useEffect(() => {
    if (adminSession) return;
    void Linking.getInitialURL().then(finish);
    const listener = Linking.addEventListener("url", ({ url }) => { void finish(url); });
    return () => listener.remove();
  }, [adminSession]);

  if (adminSession) return <Notice tone="warning">Bản thử chưa xác nhận được quản trị viên. Hãy xóa check-in này trên web.</Notice>;
  return (
    <View style={{ gap: 12 }}>
      {message ? <Notice>{message}</Notice> : null}
      <Action big tone={onDark ? "white" : "secondary"} label={busy ? "Đang đăng nhập…" : "Tiếp tục với Google"}
        icon={<SvgXml xml={googleMark} width={20} height={20} />} disabled={busy} busy={busy} onPress={() => { void start(); }} />
      {waiting && !busy && (
        <Text style={[type.small, { textAlign: "center", color: onDark ? c.onInk : c.secondary }]}>
          Đăng nhập trong trình duyệt, rồi bấm “Mở lại app HT Coaching”.
        </Text>
      )}
    </View>
  );
}
