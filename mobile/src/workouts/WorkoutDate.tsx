import { View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { displayDay } from "./labels";
import { Text } from "../ui/Text";

export function WorkoutDate({ day }: { day: string }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const [, month, date] = day.split("-");
  return (
    <View accessible accessibilityLabel={displayDay(day)} style={{ minWidth: 44 * fontScale, alignItems: "center" }}>
      <Text style={[type.title, { lineHeight: 28, color: c.text }]}>{Number(date)}</Text>
      <Text style={[type.small, { color: c.secondary }]}>Th{Number(month)}</Text>
    </View>
  );
}
