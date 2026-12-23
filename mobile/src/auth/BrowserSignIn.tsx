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
  const sending = useRef(false);

  async function run(work: () => Promise<void>) {
    if (sending.current) return;
    sending.current = true;
    try {
      await work();
    } catch (error) {
      setWaiting(false);
      setMessage(userMessage(error));
    } finally {
      sending.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  const finish = useEffectEvent((url: string | null) => run(async () => {
    const body = await readBrowserLogin(url, Platform.OS === "ios" ? "ios" : "android");
    if (!body) return;
    setMessage("");
    setBusy(true);
    onBusyChange?.(true);
    await onLogin({ provider: "browser", body });
  }));
  useEffect(() => {
    if (adminSession) return;
    void Linking.getInitialURL().then(finish);
    const listener = Linking.addEventListener("url", ({ url }) => { void finish(url); });
    return () => listener.remove();
  }, [adminSession]);

  if (adminSession) return <Notice>Bản thử chưa xác nhận được quản trị viên. Hãy xóa check-in này trên web.</Notice>;
  return (
    <View style={{ gap: 12 }}>
      {message ? <Notice>{message}</Notice> : null}
      <Action big tone={onDark ? "white" : "secondary"} label={busy ? "Đang đăng nhập…" : "Tiếp tục với Google"}
        icon={<SvgXml xml={googleMark} width={20} height={20} />} disabled={busy} busy={busy}
        onPress={() => run(async () => {
          setMessage("");
          await openBrowserLogin(Constants.expoConfig?.extra?.apiUrl ?? "");
          setWaiting(true);
        })} />
      {waiting && !busy && (
        <Text style={[type.small, { textAlign: "center", color: onDark ? c.onInk : c.secondary }]}>
          Đăng nhập trong trình duyệt, rồi bấm “Mở lại app HT Coaching”.
        </Text>
      )}
    </View>
  );
}
