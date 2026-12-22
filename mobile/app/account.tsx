import { roleLabels } from "@htcoaching/contracts";
import LogOut from "lucide-react-native/icons/log-out";
import { useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { Devices } from "../src/account/Devices";
import { DeleteAccount } from "../src/account/DeleteAccount";
import { userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { appleCredentials } from "../src/auth/providers";
import { useAppleAvailable } from "../src/auth/useAppleAvailable";
import { color, radius, size, space, type } from "../src/theme";
import { Action, Notice, Page } from "../src/ui/controls";
import { LibraryShortcuts } from "../src/ui/LibraryShortcuts";

export default function Account() {
  const { profile, session, mode, canDelete, switchMode } = useMember();
  const apple = useAppleAvailable();
  const [busy, setBusy] = useState<"link" | "logout">();
  const [linked, setLinked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const sending = useRef(false);

  async function link() {
    if (sending.current) return;
    sending.current = true;
    setBusy("link");
    setMessage("");
    try {
      const body = await appleCredentials();
      if (!body) return;
      await session.linkApple(body);
      setLinked(true);
    } catch (error) {
      setMessage(userMessage(error));
    } finally {
      sending.current = false;
      setBusy(undefined);
    }
  }

  function logout() {
    if (sending.current) return;
    sending.current = true;
    setBusy("logout");
    void session.logout();
  }

  const role = mode === "coach" && profile.role === "user" ? "trainer" : profile.role;
  const name = profile.name.trim() || roleLabels[role];
  if (deleting) return <DeleteAccount onCancel={() => setDeleting(false)} />;
  return (
    <Page tab>
      <Text style={type.screen} accessibilityRole="header">Tài khoản</Text>
      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.initial}>{Array.from(name)[0]?.toLocaleUpperCase("vi")}</Text>
        </View>
        <View style={styles.profile}>
          <Text style={type.heading}>{name}</Text>
          <Text style={type.small} selectable>{profile.email || "Chưa có địa chỉ email"}</Text>
          <Text style={styles.role}>{roleLabels[role]}</Text>
        </View>
      </View>
      {mode === "coach" && <LibraryShortcuts />}
      {message ? <Notice>{message}</Notice> : null}
      {switchMode && (
        <Action label={mode === "coach" ? "Chuyển sang Khách" : "Chuyển sang HLV"}
          disabled={!!busy} onPress={switchMode} />
      )}
      {canDelete && (
        <Action label="Trang quản trị trên web" disabled={!!busy} onPress={() => {
          void Linking.openURL("https://htcoachingweb.io.vn/admin/dashboard")
            .catch(() => setMessage("Chưa mở được trang quản trị. Vui lòng thử lại."));
        }} />
      )}
      {linked ? <Notice success>Đã liên kết tài khoản Apple.</Notice> : null}
      {apple && !linked && (
        <Action label="Liên kết tài khoản Apple" onPress={link} busy={busy === "link"} disabled={!!busy} />
      )}
      <Devices accountId={profile.id} session={session} disabled={!!busy} />
      <Action label="Đăng xuất trên thiết bị này" tone="danger" busy={busy === "logout"} disabled={!!busy} onPress={logout}
        icon={<LogOut size={20} color={color.danger} />} />
      {profile.role === "user" && (
        <Action label="Xoá tài khoản" tone="danger" disabled={!!busy} onPress={() => setDeleting(true)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.sm },
  avatar: {
    minWidth: size.thumb, minHeight: size.thumb, borderRadius: radius.xl, backgroundColor: color.subtle,
    alignItems: "center", justifyContent: "center",
  },
  initial: { ...type.screen, color: color.primary },
  profile: { flex: 1, gap: space.xs },
  role: { ...type.caption, color: color.primary },
});
