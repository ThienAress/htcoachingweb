import { useQueries } from "@tanstack/react-query";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { memo, useEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../auth/AuthGate";
import { size, type, useTheme } from "../theme";
import { readable, sessionRead } from "../ui/Catalog";
import { Action } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { BottomSheet, IconButton } from "../ui/Surfaces";
import { dayLabel, weekLabel } from "./bookingTime";
import { monday } from "./labels";
import { Text } from "../ui/Text";

/** `coach`: HLV đặt cho khách, nên không có chấm "ngày bạn đã có buổi tập". */
type Props = { day: string; today: string; onPick: (date: string) => void; disabled: boolean; coach?: boolean };

function monthAfter(first: string, delta: number) {
  const date = new Date(first + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 10);
}

function Dot() {
  const c = useTheme();
  return <View style={{ position: "absolute", bottom: 4, width: 7, height: 7, borderRadius: 4, backgroundColor: c.brand }} />;
}

function useBookedDays(starts: string[]) {
  const { session, profile } = useMember();
  const queries = useQueries({
    queries: starts.map(start => ({
      ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => session.workouts.week(start),
      staleTime: 60_000,
    })),
  });
  return new Set(queries.flatMap(query => readable(query)?.items.map(item => item.occurrenceDateKey) ?? []));
}

export const BookingDays = memo(function BookingDays({ day, today, onPick, disabled, coach }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const c = useTheme();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [first, setFirst] = useState(0);
  const offset = useRef(0);
  const [month, setMonth] = useState<string>();
  const days = Array.from({ length: 58 }, (_, i) => shiftDateKey(today, i - 1));
  const last = days[days.length - 1]!;
  const step = Math.max(48, Math.ceil(50 * fontScale)) + 6;
  const visible = Math.ceil(Math.min(width, size.content) / step) + 1;
  const from = Math.max(0, first - visible);
  const to = Math.min(days.length, first + 2 * visible);
  const starts = new Set(days.slice(first, first + visible).map(monday));
  starts.add(monday(day));
  const next = month && monthAfter(month, 1);
  const dates = month && next
    ? Array.from({ length: Number(shiftDateKey(next, -1).slice(-2)) }, (_, i) => shiftDateKey(month, i)) : [];
  for (const date of dates) if (date >= today && date <= last) starts.add(monday(date));
  const booked = useBookedDays(coach ? [] : [...starts]);
  const columns = Math.min(7, Math.max(2, Math.floor((Math.min(width, size.content) - 40) / (48 * fontScale))));
  const cell = (Math.min(width, size.content) - 40) / columns;
  const selected = days.indexOf(day);

  useEffect(() => {
    if (selected >= offset.current && selected < offset.current + visible - 2) return;
    list.current?.scrollTo({ x: Math.max(0, selected - 1) * step, animated: false });
  }, [selected, step, visible]);

  function pick(date: string) {
    setMonth(undefined);
    onPick(date);
  }

  function label(date: string) {
    return dayLabel(date) + (booked.has(date) ? ", đã có buổi tập" : "");
  }

  return (
    <View>
      <View style={[styles.line, { marginBottom: 8 }]}>
        <View style={{ flexGrow: 1 }}>
          <Text style={type.heading} accessibilityRole="header">Ngày tập</Text>
          <Text style={[type.body, { color: c.secondary }]} accessibilityLiveRegion="polite">{dayLabel(day)}</Text>
        </View>
        <Action small label="Ngày khác" disabled={disabled} icon={<CalendarDays size={18} color={disabled ? c.secondary : c.text} />}
          onPress={() => setMonth(day.slice(0, 7) + "-01")} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={list} style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ gap: 6, paddingLeft: 20 + from * step, paddingRight: 20 + (days.length - to) * step }}
        scrollEventThrottle={32} onScroll={event => {
          offset.current = Math.max(0, Math.floor(event.nativeEvent.contentOffset.x / step));
          setFirst(offset.current);
        }}>
        {days.slice(from, to).map(date => {
          const active = date === day;
          const taken = booked.has(date);
          const past = date < today;
          return (
            <Pressable key={date} accessibilityRole="button" accessibilityLabel={label(date)}
              accessibilityState={{ disabled: disabled || past, selected: active }} disabled={disabled || past}
              onPress={() => pick(date)}
              style={[styles.day, { width: step - 6, backgroundColor: active ? c.picked : taken ? "transparent" : c.muted }]}>
              <Text style={[type.small, { color: active ? c.onPicked : c.secondary }]}>{weekLabel(date)}</Text>
              <Text style={[type.title, { fontSize: 20, lineHeight: 28, color: active ? c.onPicked : taken || past ? c.secondary : c.text }]}>
                {Number(date.slice(-2))}
              </Text>
              {taken && <Dot />}
            </Pressable>
          );
        })}
      </ScrollView>
      {!coach && (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 }}>
          <View style={{ backgroundColor: c.brand, width: 7, height: 7, borderRadius: 4 }} />
          <Text style={[type.small, { flex: 1 }]}>Ngày bạn đã có buổi tập</Text>
        </View>
      )}
      {month && next && (
        <BottomSheet label="Chọn ngày tập" close={() => setMonth(undefined)} backdropColor={c.shade}>
          <View style={styles.line}>
            <IconButton label="Tháng trước" soft disabled={month <= today} onPress={() => setMonth(monthAfter(month, -1))}>
              <ChevronLeft size={22} color={month <= today ? c.secondary : c.text} />
            </IconButton>
            <Text style={[type.title, { flex: 1, textAlign: "center" }]}>
              Tháng {Number(month.slice(5, 7))}, {month.slice(0, 4)}
            </Text>
            <IconButton label="Tháng sau" soft disabled={next > last} onPress={() => setMonth(next)}>
              <ChevronRight size={22} color={next > last ? c.secondary : c.text} />
            </IconButton>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 2, marginTop: -4 }}>
            {columns === 7 && (
              <>
                {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(value => (
                  <Text key={value} style={[type.small, { width: cell, textAlign: "center" }]}>{value}</Text>
                ))}
                <View style={{ width: cell * ((new Date(month + "T00:00:00Z").getUTCDay() + 6) % 7) }} />
              </>
            )}
            {dates.map(date => {
              const active = date === day;
              const off = date < today || date > last || disabled;
              const taken = booked.has(date);
              return (
                <Pressable key={date} disabled={off} onPress={() => pick(date)} accessibilityRole="button"
                  accessibilityLabel={label(date)} accessibilityState={{ selected: active, disabled: off }}
                  style={[styles.cell, { width: cell, backgroundColor: active ? c.picked : c.surface }]}>
                  {columns < 7 && <Text style={[type.small, { color: active ? c.onPicked : c.secondary }]}>{weekLabel(date)}</Text>}
                  <Text style={[off || taken ? type.body : type.label,
                    { color: active ? c.onPicked : off || taken ? c.secondary : c.text, opacity: off ? 0.55 : 1 }]}>
                    {Number(date.slice(-2))}
                  </Text>
                  {taken && <Dot />}
                </Pressable>
              );
            })}
          </View>
          <Text style={[type.small, { marginTop: -2 }]}>
            Đặt được tới {dayLabel(last)}.{!coach && " Chấm cam là ngày bạn đã có buổi tập."}
          </Text>
        </BottomSheet>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, justifyContent: "space-between" },
  day: { alignItems: "center", justifyContent: "center", minHeight: 68, borderRadius: 16, paddingVertical: 10 },
  cell: { justifyContent: "center", alignItems: "center", minHeight: 48, paddingVertical: 10, borderRadius: 14 },
});
