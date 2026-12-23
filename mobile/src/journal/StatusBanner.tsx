import CircleCheck from "lucide-react-native/icons/circle-check";
import FilePen from "lucide-react-native/icons/file-pen";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

/** Trạng thái của cả phiếu, nằm trên cùng để biết ngay đã gửi hay chưa. */
export function StatusBanner({ title, hint, draft }: { title: string; hint?: string; draft?: boolean }) {
  const c = useTheme();
  const Icon = draft ? FilePen : CircleCheck;
  const foreground = draft ? c.text : c.success;
  return (
    <View style={[styles.banner, { backgroundColor: draft ? c.muted : c.successBg }]}>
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
