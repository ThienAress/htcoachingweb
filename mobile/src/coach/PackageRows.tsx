import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

/** Bảng nhãn và giá trị. Dòng chưa có giá trị thì ẩn, chữ dài tự xuống dòng. */
export function PackageRows({ rows, line }: { rows: readonly (readonly [string, string])[]; line?: string }) {
  const c = useTheme();
  return (
    <View>
      {rows.filter(([, value]) => value).map(([label, value], index) => (
        <View key={label} style={[styles.row, index > 0 && { borderTopWidth: 1, borderColor: line ?? c.border }]}>
          <Text style={[type.body, { color: c.secondary }]}>{label}</Text>
          <Text style={[type.label, styles.value, { color: c.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16, paddingVertical: 13 },
  value: { fontSize: 15, flexGrow: 1, flexShrink: 1, textAlign: "right" },
});
