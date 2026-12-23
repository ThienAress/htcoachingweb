import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

export function TimeWarning({ children }: { children: string }) {
  const c = useTheme();
  return (
    <View style={[styles.warning, { backgroundColor: c.warningBg }]}>
      <TriangleAlert size={22} color={c.warning} />
      <Text accessibilityRole="alert" style={[type.body, { flex: 1, color: c.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  warning: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 12 },
});
