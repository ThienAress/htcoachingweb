import Check from "lucide-react-native/icons/check";
import { View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";

type Props = { label: string; tone: "assigned" | "pass" | "fail" | "draft"; inline?: boolean; check?: boolean };

export function WorkoutTag({ label, tone, inline, check }: Props) {
  const c = useTheme();
  const [backgroundColor, color] = {
    assigned: [c.tint, c.onTint], pass: [c.successBg, c.success], fail: [c.warningBg, c.warning],
    draft: [c.muted, c.secondary],
  }[tone];
  return (
    <View style={{ backgroundColor, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 9,
      flexDirection: "row", alignItems: "center", gap: 4, alignSelf: inline ? "center" : "flex-start", maxWidth: inline ? "36%" : "100%" }}>
      {check && <Check size={14} color={color} />}
      <Text style={[type.caption, { color, flexShrink: 1 }]}>{label}</Text>
    </View>
  );
}
