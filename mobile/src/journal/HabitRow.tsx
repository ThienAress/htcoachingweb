import type { DailyHabit } from "@htcoaching/contracts";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { TaskDisc } from "../today/Barbell";
import { IconButton } from "../ui/Surfaces";
import { scheduleText } from "./schedule";
import { Text } from "../ui/Text";

function hint(habit: DailyHabit) {
  if (habit.status === "paused") return "Đã tạm dừng";
  if (!habit.scheduledToday) return "Không áp dụng hôm nay";
  if (habit.completion === "skipped") return "Đã bỏ qua hôm nay";
  const streak = habit.currentStreak > 1 ? `, ${habit.currentStreak} ngày liên tiếp` : "";
  return scheduleText(habit.schedule.daysOfWeek) + streak;
}

export function HabitRow({ habit, divider, disabled, complete, more }: {
  habit: DailyHabit; divider: boolean; disabled: boolean; complete: () => void; more: () => void;
}) {
  const c = useTheme();
  const { title, completion, scheduledToday } = habit;
  const available = scheduledToday && habit.status !== "paused";
  const done = completion === "completed";
  return (
    <View style={[styles.row, divider && { borderTopWidth: 1, borderColor: c.border }]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={"Đã làm, " + title} accessibilityHint={hint(habit)}
        disabled={disabled || !available || done} onPress={complete}
        accessibilityState={{ checked: done, disabled: disabled || !available || done }}
        style={({ pressed }) => [styles.mark, pressed && { opacity: 0.7 }]}>
        <View style={!available && { opacity: 0.4 }}><TaskDisc done={done} /></View>
        <View style={{ flex: 1 }}>
          <Text style={type.label}>{title}</Text>
          <Text style={type.small}>{hint(habit)}</Text>
        </View>
      </Pressable>
      <IconButton label={"Tùy chọn cho " + title} style={{ backgroundColor: "transparent" }} onPress={more}>
        <Ellipsis size={22} color={c.secondary} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  mark: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 10 },
});
