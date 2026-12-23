import CircleCheck from "lucide-react-native/icons/circle-check";
import Clock from "lucide-react-native/icons/clock";
import FilePen from "lucide-react-native/icons/file-pen";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

/** Trạng thái của cả phiếu, nằm trên cùng để biết ngay đã gửi hay chưa. `waiting`: đã gửi, đang chờ khách. */
export function StatusBanner({ title, hint, draft, waiting }: { title: string; hint?: string; draft?: boolean; waiting?: boolean }) {
  const c = useTheme();
  const Icon = waiting ? Clock : draft ? FilePen : CircleCheck;
  const plain = draft || waiting;
  const foreground = plain ? c.text : c.success;
  return (
    <View style={[styles.banner, { backgroundColor: plain ? c.muted : c.successBg }]}>
      <Icon size={22} color={foreground} />
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { color: foreground }]}>{title}</Text>
        {!!hint && <Text style={[type.small, { color: c.text }]}>{hint}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
});
