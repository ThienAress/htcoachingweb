import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { color, radius, size, space, type } from "../theme";

type Props = {
  name: string;
  description: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  status?: "new" | "checked";
};

export function CheckinRow({ name, description, label, onPress, disabled, status }: Props) {
  const initials = name.trim().split(/\s+/).slice(-2)
    .map(word => Array.from(word)[0]).join("").toLocaleUpperCase("vi");
  const checked = status === "checked";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      disabled={disabled} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={styles.avatar}><Text style={styles.letters}>{initials}</Text></View>
      <View style={styles.content}>
        <Text style={type.label}>{name}</Text>
        <Text style={type.small}>{description}</Text>
      </View>
      {status ? (
        <Text style={[styles.badge, checked && styles.checked]}>{checked ? "Đã check-in" : "Check-in"}</Text>
      ) : <ChevronRight color={color.secondary} size={20} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.touch, flexDirection: "row", alignItems: "center", gap: space.md,
    backgroundColor: color.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: color.border, padding: space.md,
  },
  disabled: { opacity: 0.6 },
  pressed: { backgroundColor: color.muted },
  avatar: {
    minWidth: 38, minHeight: 38, borderRadius: radius.xl, backgroundColor: color.subtle,
    alignItems: "center", justifyContent: "center",
  },
  letters: { ...type.caption, color: color.primary },
  content: { flex: 1, gap: space.xs },
  badge: {
    ...type.caption, color: color.surface, backgroundColor: color.primary,
    borderRadius: radius.sm, padding: space.sm, textAlign: "center", maxWidth: "34%",
  },
  checked: { color: color.success, backgroundColor: color.successBg },
});
