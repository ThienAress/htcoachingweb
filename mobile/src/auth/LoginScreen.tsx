import * as Apple from "expo-apple-authentication";
import Constants from "expo-constants";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from "react-native-svg";
import { userMessage } from "../api/client";
import { font, size, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { PrivacyLink } from "../ui/PrivacyLink";
import { Text } from "../ui/Text";
import { googleMark, wordmark } from "../ui/welcomeArt";
import { BrowserSignIn } from "./BrowserSignIn";
import { appleCredentials, googleCredentials } from "./providers";
import type { Login, Session } from "./session";
import { useAppleAvailable } from "./useAppleAvailable";

type Provider = "google" | "apple";

export type SignInProps = {
  onLogin: (login: Login) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  adminSession?: Pick<Session, "adminSessionId">;
  /** Nút trắng cho nền ảnh tối của màn đăng nhập. */
  onDark?: boolean;
};

export function SignInActions(props: SignInProps) {
  return Constants.expoConfig?.extra?.browserLogin === true ? <BrowserSignIn {...props} /> : <NativeSignIn {...props} />;
}

function NativeSignIn({ onLogin, onBusyChange, adminSession, onDark }: SignInProps) {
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
      <Action big tone={onDark ? "white" : "secondary"} label={busy === "google" ? "Đang đăng nhập…" : "Tiếp tục với Google"}
        icon={<SvgXml xml={googleMark} width={20} height={20} />}
        disabled={!!busy} busy={busy === "google"} onPress={() => signIn("google")} />
      {apple && (busy === "apple"
        ? <Action big busy label="Đang đăng nhập bằng Apple…" onPress={() => {}} />
        : <View pointerEvents={busy ? "none" : "auto"} accessibilityElementsHidden={!!busy}
            style={busy ? styles.disabled : undefined}>
            <Apple.AppleAuthenticationButton
              buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={Apple.AppleAuthenticationButtonStyle[onDark ? "WHITE" : "BLACK"]}
              cornerRadius={18}
              style={styles.apple}
              onPress={() => signIn("apple")}
            />
          </View>)}
    </View>
  );
}

type LoginProps = { session: Pick<Session, "login">; accountDeleted?: boolean };

export function LoginScreen({ session, accountDeleted }: LoginProps) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const headline = Math.min(46, (Math.min(width, size.content) - 48) * 0.155);
  return (
    <View style={{ flex: 1, backgroundColor: c.ink }}>
      <StatusBar style="light" />
      <Image source={require("../../assets/images/dia-ta.webp")} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: "62%", top: "50%" }}
        accessible={false} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} accessible={false}>
        <Defs>
          <LinearGradient id="loginShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.ink} stopOpacity={0.55} />
            <Stop offset="0.34" stopColor={c.ink} stopOpacity={0.2} />
            <Stop offset="0.66" stopColor={c.ink} stopOpacity={0.88} />
            <Stop offset="0.84" stopColor={c.ink} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#loginShade)" />
      </Svg>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.page}>
          <View accessible accessibilityRole="image" accessibilityLabel="HT Coaching">
            <SvgXml xml={wordmark.replaceAll("#111111", c.white)} width={190} height={31} />
          </View>
          <View style={styles.space} />
          {accountDeleted && <Notice success>Tài khoản đã được xóa.</Notice>}
          <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: headline, lineHeight: headline * 1.3, color: c.white }}>
            Mỗi ngày{"\n"}thêm một đĩa tạ
          </Text>
          <Text style={[styles.lead, { color: c.silver }]}>Tập, ăn và ghi nhật ký cùng HLV của bạn.</Text>
          <SignInActions onDark onLogin={login => session.login(login)} />
          <Text style={[type.small, styles.note, { color: c.onInk }]}>Dùng đúng tài khoản bạn đã đăng ký trên web.</Text>
          <PrivacyLink onDark />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: "100%", maxWidth: 520, alignSelf: "center", gap: 12, paddingHorizontal: 24, paddingTop: 36, paddingBottom: 36 },
  space: { flexGrow: 1, minHeight: 48 },
  lead: { fontFamily: font.regular, fontSize: 17, lineHeight: 26, marginBottom: 14 },
  note: { textAlign: "center", marginTop: 6 },
  actions: { gap: 12 },
  apple: { width: "100%", height: 56 },
  disabled: { opacity: 0.6 },
});
