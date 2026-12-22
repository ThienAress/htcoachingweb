import * as Apple from "expo-apple-authentication";
import Constants from "expo-constants";
import { useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { userMessage } from "../api/client";
import { color, radius, size, space, type } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { meal, wordmark } from "../ui/welcomeArt";
import { appleCredentials, googleCredentials } from "./providers";
import type { Login, Session } from "./session";
import { useAppleAvailable } from "./useAppleAvailable";

type Provider = Login["provider"];

type SignInProps = {
  onLogin: (login: Login) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  adminSession?: Pick<Session, "adminSessionId">;
};

export function SignInActions({ onLogin, onBusyChange, adminSession }: SignInProps) {
  const apple = useAppleAvailable();
  const [busy, setBusy] = useState<Provider>();
  const [message, setMessage] = useState("");
  const sending = useRef(false);

  async function signIn(provider: Provider) {
    if (sending.current) return;
    sending.current = true;
    onBusyChange?.(true);
    setMessage("");
    setBusy(provider);
    try {
      const sessionId = await adminSession?.adminSessionId();
      if (provider === "google") {
        const config = Constants.expoConfig?.extra?.google ?? {};
        const body = await googleCredentials(Platform.OS === "ios" ? "ios" : "android", config, sessionId);
        if (body) await onLogin({ provider, body });
      } else if (apple) {
        const body = await appleCredentials(sessionId);
        if (body) await onLogin({ provider, body });
      }
    } catch (error) {
      setMessage(userMessage(error));
    } finally {
      sending.current = false;
      onBusyChange?.(false);
      setBusy(undefined);
    }
  }

  return (
    <View style={styles.actions}>
      {message ? <Notice>{message}</Notice> : null}
      <Action label={busy === "google" ? "Đang đăng nhập…" : "Tiếp tục với Google"}
        disabled={!!busy} busy={busy === "google"} onPress={() => signIn("google")} />
      {apple && (busy === "apple"
        ? <Loading label="Đang đăng nhập bằng Apple…" />
        : <View pointerEvents={busy ? "none" : "auto"} accessibilityElementsHidden={!!busy}
            style={busy ? styles.disabled : undefined}>
            <Apple.AppleAuthenticationButton
              buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radius.md}
              style={styles.apple}
              onPress={() => signIn("apple")}
            />
          </View>)}
    </View>
  );
}

type LoginProps = { session: Pick<Session, "login">; accountDeleted?: boolean };

export function LoginScreen({ session, accountDeleted }: LoginProps) {
  return (
    <Page>
      <View style={styles.intro}>
        <View accessible accessibilityRole="image" accessibilityLabel="HT Coaching">
          <SvgXml xml={wordmark} width={200} height={32} />
        </View>
        {accountDeleted && <Notice success>Tài khoản đã được xoá.</Notice>}
        <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <SvgXml xml={meal} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
        </View>
        <Text accessibilityRole="header" style={type.welcome}>Đăng nhập</Text>
        <Text style={type.body}>Dùng tài khoản trên web để xem lịch hoạt động và theo dõi tiến độ tập luyện.</Text>
      </View>
      <SignInActions onLogin={login => session.login(login)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { flexGrow: 1, gap: space.xl, paddingHorizontal: space.xs },
  actions: { gap: space.md, paddingBottom: space.xs },
  art: {
    width: "100%", maxHeight: 260, aspectRatio: 1.3, overflow: "hidden",
    borderRadius: radius.art, backgroundColor: color.subtle,
  },
  apple: { width: "100%", height: size.button },
  disabled: { opacity: 0.6 },
});
