import { onlineVideoUrl } from "@htcoaching/contracts";
import ImageIcon from "lucide-react-native/icons/image";
import Play from "lucide-react-native/icons/play";
import Trash from "lucide-react-native/icons/trash-2";
import VideoIcon from "lucide-react-native/icons/video";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { BottomSheet, IconButton, ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import type { DemoUpload, VideoSlot, VideoSource } from "./useDemoVideo";

export const wrongLink = (value: string) => !onlineVideoUrl.safeParse(value).success;
/** Video HLV tải lên từ app hoặc web nằm chung một thư mục, khác với link YouTube tự dán. */
const uploaded = (link: string) => /\/coaching-videos\//.test(link);

const sources = [
  ["camera", VideoIcon, "Quay video", "Mở máy ảnh"], ["library", ImageIcon, "Chọn video có sẵn", "Lấy từ thư viện ảnh"],
] as const;

export function DemoVideoSheet({ choose, close }: { choose: (source: VideoSource) => void; close: () => void }) {
  const c = useTheme();
  return (
    <BottomSheet label="Thêm video mẫu" close={close} backdropColor={c.shade}>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Thêm video mẫu</Text>
      <Text style={type.body}>Tối đa 25 MB. Ai có link đều xem được, nên đừng quay mặt khách của bạn.</Text>
      <View>
        {sources.map(([source, Icon, title, hint]) => (
          <ListRow key={source} flat title={title} hint={hint} trailing={<></>} onPress={() => choose(source)}
            leading={<View style={[styles.icon, { backgroundColor: c.muted }]}><Icon size={22} color={c.text} /></View>} />
        ))}
      </View>
      <Action big label="Thôi" onPress={close} />
    </BottomSheet>
  );
}

type Props = {
  slot: VideoSlot; label: string; value: string; change: (value: string) => void; upload: DemoUpload; pick: (slot: VideoSlot) => void;
};

/** Một ô video mẫu: dán link như cũ, hoặc quay và chọn video trong máy. */
export function DemoVideoField({ slot, label, value, change, upload, pick }: Props) {
  const c = useTheme();
  const offline = useOffline();
  const [broken, setBroken] = useState(false);
  const link = value.trim();
  const spoken = label.toLowerCase();
  const wrong = wrongLink(link);
  const failure = upload.failure?.slot === slot ? upload.failure : undefined;
  const locked = offline || upload.working;
  const open = () => {
    setBroken(false);
    Linking.openURL(link).catch(() => setBroken(true));
  };
  const cannotOpen = broken && <TimeWarning>Không mở được link này. Bạn kiểm tra lại giúp nhé.</TimeWarning>;
  if (upload.sending === slot) return (
    <View style={{ gap: 8 }}>
      <Text style={[type.label, { color: c.text }]}>{label}</Text>
      <View style={[styles.sending, { backgroundColor: c.muted }]}>
        <ActivityIndicator color={c.primary} />
        <Text accessibilityLiveRegion="polite" style={[type.body, { flex: 1, color: c.text }]}>Đang tải video lên. Bạn giữ app mở tới khi xong nhé.</Text>
      </View>
      <Action small tone="link" label="Dừng tải" accessibilityLabel={"Dừng tải " + spoken} style={styles.link} onPress={upload.stop} />
    </View>
  );
  if (uploaded(link)) return (
    <View style={{ gap: 8 }}>
      <Text style={[type.label, { color: c.text }]}>{label}</Text>
      <View style={[styles.done, { backgroundColor: c.muted }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={"Xem thử " + spoken} accessibilityState={{ disabled: offline }} disabled={offline}
          onPress={open} style={({ pressed }) => [styles.watch, (pressed || offline) && { opacity: 0.7 }]}>
          <View style={[styles.play, { backgroundColor: c.picked }]}><Play size={24} color={c.onPicked} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { color: c.text }]}>Video đã tải lên</Text>
            <Text style={[type.small, { color: c.secondary }]}>{offline ? "Có mạng lại thì xem được" : "Bấm để xem thử"}</Text>
          </View>
        </Pressable>
        <IconButton label={"Bỏ " + spoken} style={{ backgroundColor: "transparent" }} onPress={() => { setBroken(false); change(""); }}>
          <Trash size={20} color={c.secondary} />
        </IconButton>
      </View>
      {cannotOpen}
    </View>
  );
  const seen = !wrong && /^http/i.test(link);
  return (
    <View style={{ gap: 4 }}>
      <Input label={label} value={value} maxLength={2048} placeholder="Dán link YouTube" keyboardType="url" autoCapitalize="none"
        autoCorrect={false} onChangeText={text => { setBroken(false); change(text); }} />
      {wrong && <TimeWarning>Link cần bắt đầu bằng https:// và không có dấu cách.</TimeWarning>}
      {cannotOpen}
      {failure && <TimeWarning>{failure.message}</TimeWarning>}
      <View style={styles.links}>
        {seen && <Action small tone="link" label="Xem thử" accessibilityLabel={"Xem thử " + spoken} disabled={offline} onPress={open} />}
        {failure?.video && <Action small tone="link" label="Tải lại video vừa rồi" disabled={locked} onPress={upload.retry} />}
        <Action small tone="link" label={failure ? "Chọn video khác" : "Quay hoặc chọn video"} busy={upload.picking === slot} disabled={locked}
          accessibilityLabel={(failure ? "Chọn video khác cho " : "Quay hoặc chọn video cho ") + spoken}
          icon={<VideoIcon size={18} color={locked ? c.secondary : c.primary} />} onPress={() => pick(slot)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  sending: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 16 },
  link: { alignSelf: "flex-start" },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: 24 },
  done: { flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10, paddingRight: 6, paddingVertical: 10, borderRadius: 16 },
  watch: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  play: { width: 56, height: 56, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
