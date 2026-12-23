import { View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "./Text";

/** Thanh các bước của phiếu nhiều bước, kèm tên bước đang mở. */
export function StepProgress({ label, steps, step }: { label: string; steps: readonly string[]; step: number }) {
  const c = useTheme();
  return (
    <View style={{ gap: 8, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
      <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="progressbar" accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: steps.length, now: step }}>
        {steps.map((title, index) => (
          <View key={title} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: index < step ? c.brand : c.unlit }} />
        ))}
      </View>
      <Text style={[type.body, { color: c.text }]}>Bước {step} trên {steps.length}: {steps[step - 1]}</Text>
    </View>
  );
}
