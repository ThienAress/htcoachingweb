import type { CoachCheckin } from "@htcoaching/contracts";
import X from "lucide-react-native/icons/x";
import { StyleSheet, View } from "react-native";
import { size, type, useTheme } from "../theme";
import { TaskDisc } from "../today/Barbell";
import { Action } from "../ui/controls";
import { useContentBottom } from "../ui/insets";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";

type Props = { receipt: CoachCheckin; edited: boolean; onEdit: () => void; onClose: () => void };

/** Thẻ báo đã trừ buổi, nổi trên menu để sửa nhanh khi bấm nhầm. */
export function CheckinReceipt({ receipt, edited, onEdit, onClose }: Props) {
  const c = useTheme();
  const bottom = useContentBottom() - 12;
  return (
    <View style={[styles.place, { bottom }]} pointerEvents="box-none">
      <View style={[styles.card, { backgroundColor: c.panel }]}>
        <TaskDisc done />
        <View style={styles.text} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Text style={[type.label, { color: c.white }]}>{edited ? "Đã lưu thay đổi của " : "Đã check-in "}{receipt.name}</Text>
          <Text style={[type.small, styles.left, { color: c.silver }]}>Gói còn {receipt.remainingSessions} buổi</Text>
        </View>
        <Action small label="Sửa" tone="white" accessibilityLabel={"Sửa check-in của " + receipt.name} onPress={onEdit} />
        <IconButton label="Ẩn thông báo check-in" ink style={{ backgroundColor: "transparent" }} onPress={onClose}>
          <X size={20} color={c.white} />
        </IconButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  card: {
    flexDirection: "row", alignItems: "center", gap: 10, width: "100%", maxWidth: size.content - 32,
    borderRadius: 20, paddingVertical: 14, paddingLeft: 16, paddingRight: 4,
  },
  text: { flex: 1, minWidth: 0 },
  left: { fontSize: 14, lineHeight: 20 },
});
