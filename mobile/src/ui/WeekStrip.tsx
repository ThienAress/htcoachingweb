import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { font, size, type, useTheme } from "../theme";
import { fullDate, shiftDateKey } from "./dates";
import { Action } from "./controls";
import { Text } from "./Text";

const labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export type DayCount = { done: number; total: number };

function DayProgress({ count, ink }: { count?: DayCount; ink: boolean }) {
  const c = useTheme();
  const inactive = ink ? c.rail : c.silver;
  return (
    <Svg width={22} height={18} viewBox="0 0 22 18" accessible={false}>
      <Rect x={0} y={8} width={22} height={2} rx={1} fill={count?.done ? c.brand : inactive} />
      {[16, 12, 8].slice(0, count?.total).map((height, i) => (
        <Rect key={height} x={3 + i * 6} y={9 - height / 2} width={4} height={height} rx={1.5}
          fill={i < (count?.done ?? 0) ? c.brand : inactive} />
      ))}
    </Svg>
  );
}

type DaysProps = {
  dateKey: string; today: string; onChange: (day: string) => void;
  /** Ngày cuối được chọn, khi màn hình chỉ xem được việc đã qua. */
  max?: string;
};

export function WeekStrip({ dateKey, today, onChange, max, ink = false, counts, plain }: DaysProps & {
  ink?: boolean; counts?: Record<string, DayCount | undefined>; plain?: boolean;
}) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = (new Date(dateKey + "T00:00:00Z").getUTCDay() + 6) % 7;
  const first = shiftDateKey(dateKey, -index);
  const cell = Math.max(size.touch, Math.ceil(fontScale * 28));
  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, (cell + 2) * (index + 0.5) - Math.min(size.content, width) / 2),
      animated: false });
  }, [index, width, cell]);
  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Chọn ngày trong tuần"
      style={styles.strip} contentContainerStyle={styles.days}>
      {labels.map((label, i) => {
        const day = shiftDateKey(first, i);
        const selected = i === index;
        const muted = !selected && day > today;
        const [backgroundColor, onPicked] = ink ? [c.white, c.ink] : [c.picked, c.onPicked];
        const onInk = selected ? backgroundColor === c.ink : ink || c.picked !== c.ink;
        const color = selected ? onPicked : muted ? (ink ? c.onInk : c.secondary) : ink ? c.white : c.text;
        const count = counts?.[day];
        const date = fullDate.format(new Date(day + "T12:00:00+07:00"));
        return (
          <Pressable key={day} accessibilityRole="button" disabled={!!max && day > max}
            accessibilityState={{ selected, disabled: !!max && day > max }}
            accessibilityLabel={date + (count ? ", đã xong " + count.done + " trên " + count.total + " việc" : "")}
            style={[styles.day, { minWidth: cell }, selected && { backgroundColor }]}
            onPress={() => onChange(day)}>
            <Text style={[type.small, { lineHeight: 18, color }]}>{label}</Text>
            <Text style={[styles.date, { color }]}>{Number(day.slice(-2))}</Text>
            {!plain && <DayProgress ink={onInk} count={count} />}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function DayControls({ dateKey, today, onChange, max }: DaysProps) {
  return (
    <View style={styles.nav}>
      <Action label="Trước" small accessibilityLabel="Ngày trước" onPress={() => onChange(shiftDateKey(dateKey, -1))} />
      {dateKey === today ? <Text style={type.label}>Hôm nay</Text>
        : <Action small tone="link" label="Về hôm nay" onPress={() => onChange(today)} />}
      <Action label="Sau" small accessibilityLabel="Ngày tiếp theo" disabled={!!max && dateKey >= max} onPress={() => onChange(shiftDateKey(dateKey, 1))} />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0 },
  days: { flexGrow: 1, alignItems: "stretch", gap: 2, paddingHorizontal: 12 },
  day: { flex: 1, gap: 6, paddingTop: 8, paddingBottom: 10, borderRadius: 14, alignItems: "center" },
  date: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  nav: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
});
