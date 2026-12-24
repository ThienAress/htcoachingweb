import CameraIcon from "lucide-react-native/icons/camera";
import ImageIcon from "lucide-react-native/icons/image";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { pickPhoto, removeTemporary } from "../meals/pickPhoto";
import { useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice } from "../ui/controls";
import { useOffline } from "../ui/useOffline";

type Source = Parameters<typeof pickPhoto>[0];

export function AvatarEditor({ name }: { name: string }) {
  const c = useTheme();
  const { profile, session } = useMember();
  const offline = useOffline();
  const [busy, setBusy] = useState<Source>();
  const [notice, setNotice] = useState<{ text: string; success?: boolean }>();
  const active = useRef(false);

  async function change(source: Source) {
    if (active.current) return;
    active.current = true;
    setBusy(source);
    setNotice(undefined);
    let uri: string | undefined;
    try {
      uri = await pickPhoto(source, true);
      if (!uri) return;
      await session.changeAvatar(uri);
      setNotice({ text: "Đã đổi ảnh đại diện.", success: true });
    } catch (error) {
      setNotice({ text: userMessage(error, "Không đọc được ảnh. Hãy chọn lại ảnh khác.") });
    } finally {
      removeTemporary(uri);
      active.current = false;
      setBusy(undefined);
    }
  }

  return (
    <View style={styles.body}>
      <View style={styles.photo}><Avatar name={name} uri={profile.avatar} size={144} /></View>
      {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để đổi ảnh.</Notice>}
      {notice && <Notice success={notice.success}>{notice.text}</Notice>}
      <Action label="Chọn từ thư viện" tone="primary" busy={busy === "library"} disabled={offline || !!busy}
        icon={<ImageIcon size={20} color={c.onPrimary} />} onPress={() => { void change("library"); }} />
      <Action label="Chụp ảnh mới" busy={busy === "camera"} disabled={offline || !!busy} style={{ backgroundColor: c.surface }}
        icon={<CameraIcon size={20} color={c.text} />} onPress={() => { void change("camera"); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingHorizontal: 16 },
  photo: { alignItems: "center", paddingTop: 20, paddingBottom: 24 },
});
