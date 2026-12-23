import type { TrainingBooking } from "@htcoaching/contracts";
import { router } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { readable } from "../ui/Catalog";
import { dateTime, shiftDateKey } from "../ui/dates";
import { IconButton } from "../ui/Surfaces";
import { dayLabel, weekLabel } from "./bookingTime";
import { displayDay, exerciseType, monday, trainerLabel } from "./labels";
import { usePlanForDay } from "./usePlanForDay";
import { useTrainingNow } from "./useTrainingNow";
import { WorkoutTag } from "./WorkoutTag";
import { Text } from "../ui/Text";

export function WeekHeader({ start, today, change }: {
  start: string; today: string; change: (day: string) => void;
}) {
  const c = useTheme();
  const end = shiftDateKey(start, 6);
  const current = monday(today) === start;
  const first = start.slice(0, 7) === end.slice(0, 7) ? Number(start.slice(-2)) : displayDay(start).slice(0, 5);
  const range = first + " đến " + Number(end.slice(-2)) + " tháng " + Number(end.slice(5, 7));
  return (
    <View style={styles.week}>
      <IconButton label="Tuần trước" onPress={() => change(shiftDateKey(start, -7))}>
        <ChevronLeft size={22} color={c.text} />
      </IconButton>
      <Pressable style={styles.range} accessibilityRole="button" accessibilityLabel="Tuần này"
        disabled={current} onPress={() => change(today)}>
        <Text style={[type.title, { textAlign: "center", lineHeight: 28, color: c.text }]}>
          {current ? range : displayDay(start) + " đến " + displayDay(end)}
        </Text>
        <Text style={[type.small, { textAlign: "center", color: current ? c.secondary : c.pressed }]}>
          {current ? "Tuần này" : "Về tuần này"}
        </Text>
      </Pressable>
      <IconButton label="Tuần sau" onPress={() => change(shiftDateKey(start, 7))}>
        <ChevronRight size={22} color={c.text} />
      </IconButton>
    </View>
  );
}

function BookingCard({ item, open, now }: { item: TrainingBooking; now: number; open: (item: TrainingBooking) => void }) {
  const c = useTheme();
  const plan = readable(usePlanForDay(item.canCancel ? undefined : item.occurrenceDateKey));
  const title = item.canCancel ? "Buổi bạn tự đặt" : plan?.title || exerciseType(item.exerciseType);
  const done = item.status === "completed";
  const past = Date.parse(item.occurrenceDateKey + "T" + item.startTime + ":00+07:00") <= now;
  const status = done ? "Đã check-in" : past ? "Đã qua" : "Sắp tới";
  const trainer = trainerLabel(item.trainerName);
  const hint = [item.startTime, trainer].filter(Boolean).join(", ");
  const details = ["Kết thúc lúc " + item.endTime, trainer, status,
    plan && "Chạm để mở giáo án. Nhấn giữ để xem chi tiết buổi tập."].filter(Boolean).join(", ");

  function show() {
    if (plan) router.push({ pathname: "/workout-plan", params: { id: plan.id } });
    else open(item);
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title + ", " + dayLabel(item.occurrenceDateKey) + ", " + item.startTime}
      accessibilityHint={details} onPress={show} onLongPress={plan ? () => open(item) : undefined}
      style={({ pressed }) => [styles.booking, { backgroundColor: c.muted, opacity: pressed ? 0.75 : 1 },
        item.canCancel && { borderWidth: 2, borderColor: c.brand, paddingVertical: 12, paddingHorizontal: 14 }]}>
      <View style={{ flexGrow: 1, flexBasis: 142 }}>
        <Text style={[type.label, { color: c.text }]}>{title}</Text>
        <Text style={type.small}>{hint}</Text>
        {!item.canCancel && item.lastEditAt && <Text style={type.small}>Lần đổi gần nhất: {dateTime.format(new Date(item.lastEditAt))}</Text>}
        {!item.canCancel && !!item.notes && <Text style={type.small}>{item.notes}</Text>}
      </View>
      <View style={{ alignSelf: "center" }}><WorkoutTag label={status} tone={done ? "pass" : "assigned"} /></View>
    </Pressable>
  );
}

export function WeekRows({ items, start, open }: {
  items: TrainingBooking[]; start: string; open: (item: TrainingBooking) => void;
}) {
  const c = useTheme();
  const now = useTrainingNow();
  return (
    <View style={{ marginTop: -8 }}>
      {Array.from({ length: 7 }, (_, index) => {
        const day = shiftDateKey(start, index);
        const rows = items.filter(row => row.occurrenceDateKey === day);
        return (
          <View key={day} style={styles.day}>
            <View style={{ minWidth: 36, alignItems: "center" }}>
              <Text style={type.small}>{weekLabel(day)}</Text>
              <Text style={[type.title, { fontSize: 20, lineHeight: 26, color: c.text }]}>{Number(day.slice(-2))}</Text>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {rows.length === 0 && <Text style={[type.body, { color: c.secondary }]}>Nghỉ</Text>}
              {rows.map(item => <BookingCard now={now} key={item.id} item={item} open={open} />)}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { paddingTop: 4, paddingBottom: 18, paddingHorizontal: 20, flexDirection: "row", gap: 8, alignItems: "center" },
  range: { alignItems: "center", flex: 1, justifyContent: "center", minHeight: 48 },
  day: { flexDirection: "row", gap: 16, paddingVertical: 7, alignItems: "center" },
  booking: { minHeight: 76, paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", gap: 12, alignItems: "center",
    flexWrap: "wrap", alignContent: "center", borderRadius: 18 },
});
