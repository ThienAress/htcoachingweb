import { Pressable, StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Text } from "../ui/Text";

export function RatingScale({ label, choices, value, disabled, onChange }: {
  label: string; choices: readonly string[]; value: number; disabled: boolean; onChange: (index: number) => void;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Text style={type.heading}>{label}</Text>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {choices.map((choice, index) => {
          const selected = index === value;
          const foreground = selected ? c.onPicked : c.text;
          return (
            <Pressable key={choice} accessibilityRole="radio" accessibilityLabel={choice} disabled={disabled}
              accessibilityHint={selected && !disabled ? "Chạm lại để bỏ chọn" : undefined}
              accessibilityState={{ checked: selected, disabled }} onPress={() => onChange(index)}
              style={({ pressed }) => [styles.level, { backgroundColor: selected ? c.picked : c.muted },
                (pressed || (disabled && !selected)) && { opacity: 0.6 }]}>
              <Text style={[styles.number, { color: foreground }]}>{index + 1}</Text>
              <Text style={[styles.name, { color: foreground }]}>{choice}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  level: {
    flex: 1, alignItems: "center", justifyContent: "center", gap: 2, minHeight: 72, paddingVertical: 8,
    paddingHorizontal: 4, borderRadius: 16,
  },
  number: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  name: { fontFamily: font.semibold, fontSize: 13, lineHeight: 17, textAlign: "center" },
});
