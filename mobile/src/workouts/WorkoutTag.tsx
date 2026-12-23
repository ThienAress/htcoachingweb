import { View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

type Props = { label: string; tone: "assigned" | "pass" | "fail"; inline?: boolean };

export function WorkoutTag({ label, tone, inline }: Props) {
  const c = useTheme();
  const [backgroundColor, color] = {
    assigned: [c.tint, c.onTint], pass: [c.successBg, c.success], fail: [c.warningBg, c.warning],
  }[tone];
  return (
    <View style={{ backgroundColor, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 9,
      alignSelf: inline ? "center" : "flex-start", maxWidth: inline ? "36%" : "100%" }}>
      <Text style={[type.caption, { color }]}>{label}</Text>
    </View>
  );
}
