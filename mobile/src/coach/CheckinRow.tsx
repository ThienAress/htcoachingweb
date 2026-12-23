import type { CheckinOption } from "@htcoaching/contracts";
import Check from "lucide-react-native/icons/check";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { font, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { checkinTime } from "./time";
import { Text } from "../ui/Text";

type Props = { order: CheckinOption; onPress: () => void; disabled?: boolean; divider?: boolean };

export function CheckinRow({ order, onPress, disabled, divider }: Props) {
  const c = useTheme();
  const { name, sessions, checkedInTodayAt } = order;
  const last = sessions === 1;
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 350;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={"Check-in cho " + name + ", " + order.package + ", còn " + sessions + " buổi" +
        (checkedInTodayAt ? ", đã check-in hôm nay" : "")}
      style={({ pressed }) => [styles.row, narrow && { gap: 10 }, divider && { borderTopWidth: 1, borderColor: c.border },
        (pressed || disabled) && { opacity: 0.6 }]}>
      <Avatar name={name} soft={!!checkedInTodayAt} />
      <View style={styles.content}>
        <Text style={[type.label, styles.name]}>{name}</Text>
        <Text style={[type.small, last && { fontFamily: font.semibold, color: c.danger }]}>{order.package}, còn {sessions}</Text>
      </View>
      {checkedInTodayAt ? (
        <View style={[styles.done, { backgroundColor: c.successBg }]}>
          <Check size={14} color={c.success} strokeWidth={2.6} />
          <Text style={[type.caption, { color: c.success }]}>{checkinTime(checkedInTodayAt).hour}</Text>
        </View>
      ) : (
        <View style={[styles.action, { backgroundColor: c.primary }, narrow && { paddingHorizontal: 12 }]}>
          <Text style={[styles.actionText, { color: c.onPrimary }]}>Check-in</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 80, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, marginHorizontal: 16 },
  content: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, lineHeight: 24 },
  done: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  action: { minHeight: 44, justifyContent: "center", borderRadius: 12, paddingHorizontal: 16 },
  actionText: { fontFamily: font.bold, fontSize: 14, lineHeight: 20 },
});
