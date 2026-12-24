import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { size, type, useTheme } from "../theme";
import { shiftDateKey } from "../ui/dates";
import { Problem } from "../ui/Notice";
import { BottomSheet, IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { dayLabel, weekLabel } from "../workouts/bookingTime";
import { displayDay } from "../workouts/labels";

function monthAfter(first: string, delta: number) {
  const date = new Date(first + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 10);
}

type Props = {
  label: string; value: string; onChange: (day: string) => void; today: string; min: string; max: string; disabled?: boolean; problem?: string;
};

function Month({ label, value, today, min, max, onChange, close }: Omit<Props, "disabled" | "problem"> & { close: () => void }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const shown = value || (today < min ? min : today > max ? max : today);
  const [month, setMonth] = useState(shown.slice(0, 7) + "-01");
  const next = monthAfter(month, 1);
  const days = Array.from({ length: Number(shiftDateKey(next, -1).slice(-2)) }, (_, index) => shiftDateKey(month, index));
  const inner = Math.min(width, size.content) - 40;
  const columns = Math.min(7, Math.max(2, Math.floor(inner / (48 * fontScale))));
  const cell = inner / columns;
  return (
    <BottomSheet label={"Chọn " + label.toLowerCase()} close={close} backdropColor={c.shade}>
      <View style={styles.head}>
        <IconButton label="Tháng trước" soft disabled={month <= min} onPress={() => setMonth(monthAfter(month, -1))}>
          <ChevronLeft size={22} color={month <= min ? c.secondary : c.text} />
        </IconButton>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.title, { flex: 1, textAlign: "center" }]}>
          Tháng {Number(month.slice(5, 7))}, {month.slice(0, 4)}
        </Text>
        <IconButton label="Tháng sau" soft disabled={next > max} onPress={() => setMonth(next)}>
          <ChevronRight size={22} color={next > max ? c.secondary : c.text} />
        </IconButton>
      </View>
      <View style={styles.grid}>
        {columns === 7 && (
          <>
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(name => (
              <Text key={name} style={[type.small, { width: cell, textAlign: "center" }]}>{name}</Text>
            ))}
            <View style={{ width: cell * ((new Date(month + "T00:00:00Z").getUTCDay() + 6) % 7) }} />
          </>
        )}
        {days.map(day => {
          const active = day === value;
          const off = day < min || day > max;
          return (
            <Pressable key={day} accessibilityRole="button" accessibilityLabel={dayLabel(day)} accessibilityState={{ selected: active, disabled: off }}
              disabled={off} onPress={() => { onChange(day); close(); }}
              style={[styles.cell, { width: cell, backgroundColor: active ? c.picked : c.surface }]}>
              {columns < 7 && <Text style={[type.small, { color: active ? c.onPicked : c.secondary }]}>{weekLabel(day)}</Text>}
              <Text style={[off ? type.body : type.label, { color: active ? c.onPicked : off ? c.secondary : c.text, opacity: off ? 0.55 : 1 }]}>
                {Number(day.slice(-2))}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/** Ô ngày: bấm vào thì mở lịch tháng, không phải gõ. */
export function DateField({ disabled, problem, ...props }: Props) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const { label, value } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={[type.label, { color: c.text }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ", " + (value ? displayDay(value) : "chưa chọn")}
        accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, { borderColor: c.strongBorder, backgroundColor: c.surface },
          !!problem && { borderColor: c.danger, borderWidth: 2, margin: -0.5 }, pressed && { opacity: 0.7 }]}>
        <Text style={[type.body, { flex: 1, fontSize: 16, color: value ? c.text : c.secondary }]}>{value ? displayDay(value) : "Chọn ngày"}</Text>
        <CalendarDays size={20} color={c.secondary} />
      </Pressable>
      <Problem>{problem}</Problem>
      {open && <Month {...props} close={() => setOpen(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 2 },
  cell: { justifyContent: "center", alignItems: "center", minHeight: 48, paddingVertical: 10, borderRadius: 14 },
});
