import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

/** Tên bên trái, giá trị bên phải. Giá trị dài thì xuống dòng riêng. */
export function FactRows({ rows }: { rows: readonly (readonly [label: string, value: string | number])[] }) {
  const c = useTheme();
  return rows.map(([label, value]) => (
    <View key={label} style={styles.fact}>
      <Text style={[type.body, { color: c.secondary }]}>{label}</Text>
      <Text selectable style={[type.label, styles.value, { color: c.text }]}>{value}</Text>
    </View>
  ));
}

const styles = StyleSheet.create({
  fact: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, justifyContent: "space-between" },
  value: { flexShrink: 1, textAlign: "right" },
});
