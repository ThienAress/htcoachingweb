import X from "lucide-react-native/icons/x";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";

/** Đầu bảng kéo lên: hình bên trái (nếu có), tên, dòng phụ và nút đóng. */
export function SheetTitle({ title, hint, leading, closeLabel, onClose, disabled }: {
  title: string; hint?: string; leading?: ReactNode; closeLabel: string; onClose: () => void; disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={styles.row}>
      {leading}
      <View style={styles.text}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{title}</Text>
        {!!hint && <Text style={[type.body, { color: c.secondary }]}>{hint}</Text>}
      </View>
      <IconButton label={closeLabel} soft disabled={disabled} onPress={onClose}><X size={22} color={c.text} /></IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 34 },
});
