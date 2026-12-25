import { roleLabels } from "@htcoaching/contracts";
import { router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import Camera from "lucide-react-native/icons/camera";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import ExternalLink from "lucide-react-native/icons/external-link";
import LogOut from "lucide-react-native/icons/log-out";
import Shield from "lucide-react-native/icons/shield";
import Smartphone from "lucide-react-native/icons/smartphone";
import Trash2 from "lucide-react-native/icons/trash-2";
import UserRound from "lucide-react-native/icons/user-round";
import UsersRound from "lucide-react-native/icons/users-round";
import { useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { AvatarEditor } from "../src/account/AvatarEditor";
import { CoachDeletion } from "../src/account/CoachDeletion";
import { ContactForm } from "../src/account/ContactForm";
import { Devices, useDevices } from "../src/account/Devices";
import { DeleteAccount } from "../src/account/DeleteAccount";
import { PackageList, PackageRow } from "../src/account/PackageList";
import { userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { appleCredentials } from "../src/auth/providers";
import { useAppleAvailable } from "../src/auth/useAppleAvailable";
import { privacyProblem, privacyUrl, useOutsideLink } from "../src/links";
import { useInbox } from "../src/notifications/NotificationBell";
import { type, useTheme } from "../src/theme";
import { Avatar } from "../src/ui/Avatar";
import { Notice, Page } from "../src/ui/controls";
import { LibraryShortcuts } from "../src/ui/LibraryShortcuts";
import { Header, ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";

function NotificationRow() {
  const c = useTheme();
  const unread = useInbox().data?.unreadCount;
  return (
    <ListRow title="Thông báo" divider leading={<Bell size={24} color={c.secondary} />} onPress={() => router.push("/notifications")}
      hint={unread === undefined ? "Nhắc nhật ký, báo cáo và nhận xét" : unread ? unread + " thông báo chưa đọc" : "Đã đọc hết"} />
  );
}

export default function Account() {
  const c = useTheme();
  const { profile, session, mode, canDelete, clientsEnabled, switchMode } = useMember();
  const apple = useAppleAvailable();
  const devices = useDevices(profile.id, session);
  const [busy, setBusy] = useState<"link" | "logout">();
  const [linked, setLinked] = useState(false);
  const [view, setView] = useState<"avatar" | "contact" | "packages" | "devices" | "delete">();
  const [message, setMessage] = useState("");
  const sending = useRef(false);
  const privacy = useOutsideLink();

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
  if (view === "delete") {
    return profile.role === "user" ? <DeleteAccount onCancel={() => setView(undefined)} /> : <CoachDeletion back={() => setView(undefined)} />;
  }
  if (view === "packages") return <PackageList back={() => setView(undefined)} />;
  if (view === "avatar") {
    return (
      <Page tab edge>
        <Header title="Ảnh đại diện" onBack={() => setView(undefined)} />
        <AvatarEditor name={name} />
      </Page>
    );
  }
  if (view === "contact") {
    return (
      <Page tab edge>
        <Header title="Thông tin cá nhân" onBack={() => setView(undefined)} />
        <ContactForm />
      </Page>
    );
  }
  if (view === "devices") {
    return (
      <Page tab edge refreshing={devices.isRefetching} onRefresh={() => { void devices.refetch(); }}>
        <Header title="Thiết bị đăng nhập" onBack={() => setView(undefined)} />
        <View style={styles.body}><Devices accountId={profile.id} session={session} /></View>
      </Page>
    );
  }
  const other = mode === "coach" ? "Chuyển sang Khách" : "Chuyển sang HLV";
  const count = devices.data?.length;
  return (
    <Page tab edge>
      <Header title="Tài khoản" back={false} />
      <View style={styles.body}>
        <View style={styles.identity}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" disabled={!!busy} onPress={() => setView("avatar")}
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <Avatar name={name} uri={profile.avatar} size={72} />
            <View style={[styles.camera, { backgroundColor: c.surface, borderColor: c.bg }]}><Camera size={15} color={c.text} /></View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={type.title}>{name}</Text>
            <Text style={[type.body, { color: c.secondary }]}>{roleLabels[role]}</Text>
            {!!profile.email && <Text style={type.small} selectable>{profile.email}</Text>}
          </View>
        </View>
        {mode === "coach" && <LibraryShortcuts practice={clientsEnabled} />}
        {message || privacy.problem ? <Notice>{message || privacy.problem}</Notice> : null}
        {linked ? <Notice success>Đã liên kết tài khoản Apple.</Notice> : null}
        <Sheet>
          <ListRow title="Thông tin cá nhân" hint="Tên, số điện thoại, địa chỉ" disabled={!!busy}
            leading={<UserRound size={24} color={c.secondary} />} onPress={() => setView("contact")} />
          <PackageRow disabled={!!busy} onPress={() => setView("packages")} />
          {mode === "customer" && <NotificationRow />}
          <ListRow title="Thiết bị đăng nhập" divider disabled={!!busy}
            hint={count === undefined ? "Xem nơi đang đăng nhập" : count + " thiết bị"}
            leading={<Smartphone size={24} color={c.secondary} />} onPress={() => setView("devices")} />
          {apple && !linked && (
            <ListRow title="Liên kết tài khoản Apple" divider busy={busy === "link"} disabled={!!busy}
              leading={<CircleUserRound size={24} color={c.secondary} />} onPress={() => { void link(); }} />
          )}
          <ListRow title="Quyền riêng tư" divider disabled={!!busy} leading={<Shield size={24} color={c.secondary} />}
            onPress={() => privacy.open(privacyUrl(), privacyProblem)} />
        </Sheet>
        {(switchMode || canDelete) && (
          <Sheet>
            {switchMode && (
              <ListRow title={other} hint={mode === "coach" ? "Xem lịch tập, bữa ăn của chính bạn" : "Check-in và xem khách của bạn"}
                leading={<UsersRound size={24} color={c.secondary} />} disabled={!!busy} onPress={switchMode} />
            )}
            {canDelete && (
              <ListRow title="Trang quản trị trên web" hint="Mở bằng trình duyệt" divider={!!switchMode} disabled={!!busy}
                leading={<ExternalLink size={24} color={c.secondary} />} onPress={() => {
                  void Linking.openURL("https://htcoachingweb.io.vn/admin/dashboard")
                    .catch(() => setMessage("Chưa mở được trang quản trị. Vui lòng thử lại."));
                }} />
            )}
          </Sheet>
        )}
        <Sheet>
          <ListRow title="Đăng xuất trên thiết bị này" busy={busy === "logout"} disabled={!!busy} trailing={<View />}
            leading={<LogOut size={24} color={c.text} />} onPress={logout} />
          {(profile.role === "user" || profile.role === "trainer") && (
            <ListRow title="Xóa tài khoản" danger divider disabled={!!busy} trailing={<View />}
              leading={<Trash2 size={24} color={c.danger} />} onPress={() => setView("delete")} />
          )}
        </Sheet>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16 },
  identity: { flexDirection: "row", alignItems: "center", gap: 16, padding: 4 },
  camera: { position: "absolute", right: -4, bottom: -2, width: 30, height: 30, borderRadius: 15, borderWidth: 2,
    alignItems: "center", justifyContent: "center" },
});
