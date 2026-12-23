import { View } from "react-native";
import { type, useTheme } from "../theme";
import { duration, shortDay, weekday, type Interval } from "./bookingTime";
import { trainerLabel } from "./labels";
import { Text } from "../ui/Text";

type Props = { slot: Interval & { occurrenceDateKey: string }; trainer: string };

export function BookingSummary({ slot, trainer }: Props) {
  const c = useTheme();
  const day = slot.occurrenceDateKey;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
      <View style={{ minWidth: 76, minHeight: 76, alignItems: "center", justifyContent: "center",
        backgroundColor: c.ink, paddingHorizontal: 6, borderRadius: 18 }}>
        <Text style={[type.small, { color: c.white }]}>{weekday(day)}</Text>
        <Text style={[type.title, { color: c.white }]}>{shortDay(day)}</Text>
      </View>
      <View style={{ flexGrow: 1, flexBasis: 172 }}>
        <Text style={[type.title, { fontSize: 26, lineHeight: 36, color: c.text }]}>
          {slot.startTime} đến {slot.endTime}
        </Text>
        <Text style={[type.body, { color: c.secondary }]}>
          {[duration(slot) + " phút", trainerLabel(trainer)].filter(Boolean).join(" cùng ")}
        </Text>
      </View>
    </View>
  );
}
