import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable, StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Text } from "../ui/Text";

export type Change = { text: string; good: boolean };

/** Chỉ số đang xem, viết lớn ở đầu mục. */
export function MetricHead({ label, value, unit, hint, change }: {
  label: string; value: string; unit?: string; hint?: string; change?: Change;
}) {
  const c = useTheme();
  const words = unit === undefined;
  return (
    <View>
      <Text style={[type.body, { color: c.secondary }]} accessibilityRole="header">{label}</Text>
      <View style={styles.head}>
        <Text style={[styles.value, words && styles.words, { color: c.text }]}>
          {value}{unit === "%" ? unit : !!unit && <Text style={[type.heading, { color: c.text }]}> {unit}</Text>}
        </Text>
        {change && (
          <Text style={[styles.tag, { color: change.good ? c.success : c.text,
            backgroundColor: change.good ? c.successBg : c.muted }]}>{change.text}</Text>
        )}
      </View>
      {!!hint && <Text style={type.small}>{hint}</Text>}
    </View>
  );
}

export function MetricRow({ label, value, words, change, divider, onPress }: {
  label: string; value: string; words?: boolean; change?: Change; divider: boolean; onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      accessibilityValue={{ text: value + (change ? ", " + change.text : "") }}
      style={({ pressed }) => [styles.row, divider && { borderTopWidth: 1, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
      <Text style={[type.label, { flex: 1, color: c.text }]}>{label}</Text>
      <View style={styles.amount}>
        <Text style={words ? [type.body, { color: c.secondary }] : [styles.number, { color: c.text }]}>{value}</Text>
        {change && <Text style={[type.small, { color: change.good ? c.success : c.secondary }]}>{change.text}</Text>}
      </View>
      <ChevronRight size={20} color={c.secondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 12 },
  value: { fontFamily: font.display, fontSize: 56, lineHeight: 70 },
  words: { fontSize: 32, lineHeight: 46 },
  tag: { ...type.label, fontSize: 14, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, marginBottom: 12, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingVertical: 12, marginHorizontal: 16 },
  amount: { alignItems: "flex-end", flexShrink: 1 },
  number: { fontFamily: font.display, fontSize: 20, lineHeight: 28 },
});
