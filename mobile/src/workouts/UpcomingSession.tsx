import type { TrainingBooking } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useId, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useMember } from "../auth/AuthGate";
import { font, type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Skeleton } from "../ui/controls";
import { dayTitle, hour, shiftDateKey } from "../ui/dates";
import { useVietnamToday } from "../ui/useVietnamToday";
import { exerciseType, monday, trainerLabel } from "./labels";

const weekdays = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export function nearestSession(items: TrainingBooking[], today: string, now: string) {
  return items.filter(item => item.status === "scheduled" &&
    (item.occurrenceDateKey > today || (item.occurrenceDateKey === today && item.startTime >= now)))
    .sort((a, b) => a.occurrenceDateKey.localeCompare(b.occurrenceDateKey) || a.startTime.localeCompare(b.startTime))[0];
}

function useWeek(start: string, enabled: boolean) {
  const { profile, session } = useMember();
  return useQuery({
    ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => session.workouts.week(start), enabled,
  });
}

export function UpcomingSession() {
  const today = useVietnamToday();
  const [now, setNow] = useState(() => hour.format(new Date()));
  const start = monday(today);
  const week = useWeek(start, true);
  const data = readable(week);
  const current = data && nearestSession(data.items, today, now);
  const nextWeek = useWeek(shiftDateKey(start, 7), !!data && !current);
  const next = readable(nextWeek);
  const booking = current ?? (next && nearestSession(next.items, today, now));

  useEffect(() => {
    const update = () => setNow(hour.format(new Date()));
    const timer = setInterval(update, 30_000);
    const subscription = AppState.addEventListener("change", update);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  if (week.isPending || (data && !current && nextWeek.isPending)) return <Skeleton height={300} radius={26} />;
  return (
    <View style={{ gap: 12 }}>
      <ReadStatus query={week} loading="Đang tải lịch tập…" />
      {data && !current && <ReadStatus query={nextWeek} loading="Đang tải lịch tập tuần sau…" />}
      {(current || (data && next)) && <SessionCard booking={booking} />}
    </View>
  );
}

function SessionCard({ booking }: { booking?: TrainingBooking }) {
  const { profile, session } = useMember();
  const cache = useQueryClient();
  const c = useTheme();
  const gradient = useId().replace(/:/g, "");
  const [height, setHeight] = useState(300);
  const day = booking?.occurrenceDateKey;
  const query = useQuery({
    ...sessionRead, queryKey: ["workout-plans", profile.id, "day", day], enabled: !!day,
    queryFn: async ({ signal }) => {
      // Máy chủ trả giáo án từ mới tới cũ. Dừng ngay khi qua ngày cần tìm.
      for (let page = 1; day && !signal.aborted; page++) {
        const result = await cache.fetchQuery({
          ...sessionRead, queryKey: ["workout-plans", profile.id, page], queryFn: () => session.workouts.plans(page),
        });
        const match = result.items.find(item => item.dateKey === day);
        if (match) return match;
        if (!result.items.length || page * result.limit >= result.total || result.items.at(-1)!.dateKey < day) break;
      }
      return null;
    },
  });
  const plan = readable(query);
  const title = plan?.title || (booking ? exerciseType(booking.exerciseType) : "Sẵn sàng tập luyện?");
  const action = plan ? "Xem giáo án" : booking ? "Xem lịch tập" : "Đặt lịch tập";
  const trainer = trainerLabel(booking?.trainerName || plan?.trainerName || "");
  const detail = [plan && plan.exerciseCount + " bài", trainer && (plan ? "cùng " : "") + trainer].filter(Boolean).join(" ");
  const date = day && new Date(day + "T00:00:00Z");
  const time = booking && date && weekdays[date.getUTCDay()] + ", " + booking.startTime + " đến " + booking.endTime;

  function open() {
    if (plan) router.push({ pathname: "/workout-plan", params: { id: plan.id } });
    else router.push({ pathname: "/training-schedule", params: day ? { dateKey: day } : { book: "1" } });
  }

  if (booking && query.isPending) return <Skeleton height={300} radius={26} />;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={action}
        accessibilityHint={[date && dayTitle.format(date), time, title, detail].filter(Boolean).join(", ")}
        onLayout={event => setHeight(event.nativeEvent.layout.height)}
        onPress={open} style={({ pressed }) => [styles.card, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]}>
        <Image source={require("../../assets/images/phong-tap.webp")} contentFit="cover" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.ink} stopOpacity={0.12} />
                <Stop offset={96 / height} stopColor={c.ink} stopOpacity={0.6} />
                <Stop offset="1" stopColor={c.ink} stopOpacity={0.92} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={"url(#" + gradient + ")"} />
          </Svg>
        </View>
        {!!time && <Text style={[type.body, { color: c.white }]}>{time}</Text>}
        <Text style={[type.screen, { fontSize: 36, lineHeight: 48, color: c.white }]}>{title}</Text>
        {!!detail && <Text style={[type.body, { color: c.silver }]}>{detail}</Text>}
        <View style={[styles.action, { backgroundColor: c.white }]}>
          <Text style={[type.label, { fontFamily: font.bold, textAlign: "center", color: c.ink }]}>{action}</Text>
        </View>
      </Pressable>
      {booking && <ReadStatus query={query} loading="Đang tải giáo án…" />}
    </>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 300, borderRadius: 26, overflow: "hidden", padding: 20, paddingTop: 96,
    justifyContent: "flex-end", gap: 2 },
  action: { alignItems: "center", justifyContent: "center", minHeight: 52, padding: 10, marginTop: 14, borderRadius: 14 },
});
