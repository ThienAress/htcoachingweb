import { StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { invalidNumber, rangeMessage, type Numeric } from "./numbers";
import { Text } from "../ui/Text";

export function MeasureCard({ spec, value, previous, disabled, change }: {
  spec: Numeric & { unit: string }; value: string; previous?: string; disabled: boolean; change: (next: string) => void;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const invalid = invalidNumber(value, spec);
  return (
    <View style={[styles.card, { backgroundColor: c.muted }]}>
      <Text style={type.small}>{spec.label}</Text>
      <View style={[styles.line, { borderColor: invalid ? c.danger : value ? c.brand : c.strongBorder }]}>
        <TextInput accessibilityLabel={`${spec.label} (${spec.unit})`} value={value} editable={!disabled} maxLength={16}
          placeholder={disabled ? "–" : "Nhập"} placeholderTextColor={c.secondary} selectTextOnFocus
          keyboardType="decimal-pad" onChangeText={change}
          style={[styles.value, { color: c.text, minHeight: 48 * Math.max(1, fontScale) }]} />
        <Text style={[type.body, { color: c.secondary }]}>{spec.unit}</Text>
      </View>
      {invalid
        ? <Text style={[type.small, { color: c.danger }]} accessibilityRole="alert">{rangeMessage(spec)}</Text>
        : !!previous && <Text style={type.small}>{previous}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, flexBasis: "45%", borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 4, borderBottomWidth: 2 },
  value: { flex: 1, minWidth: 0, fontFamily: font.display, fontSize: 26, padding: 0 },
});
