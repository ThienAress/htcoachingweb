import { View } from "react-native";
import { type, useTheme } from "../theme";
import { dayTitle } from "../ui/dates";
import { Header } from "../ui/Surfaces";
import { Text } from "../ui/Text";

/** Đầu trang của một buổi tập: ngày, tên buổi, người giao và lời dặn của HLV. */
export function WorkoutHero({ dateKey, title, subtitle, note }: { dateKey: string; title: string; subtitle: string; note: string }) {
  const c = useTheme();
  const day = dayTitle.format(new Date(dateKey + "T00:00:00Z"));
  return (
    <>
      <Header ink title={day[0]?.toUpperCase() + day.slice(1)} titleStyle={[type.body, { color: c.silver }]} />
      <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <Text accessibilityRole="header" style={[type.screen, { color: c.white, fontSize: 38, lineHeight: 50 }]}>
          {title}
        </Text>
        <Text style={[type.body, { color: c.silver }]}>{subtitle}</Text>
        {!!note && (
          <Text style={[type.body, { color: c.white, backgroundColor: c.ink3, paddingVertical: 12,
            paddingHorizontal: 14, marginTop: 14, borderRadius: 14 }]}>{note}</Text>
        )}
      </View>
    </>
  );
}
