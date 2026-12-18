import type { WeeklyPeriod } from "@htcoaching/contracts";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice } from "../meals/fields";
import { ReportComments } from "../meals/MealComments";
import { type } from "../theme";
import { layout } from "../ui/QueryContent";
import { TrackingResult } from "../ui/Tracking";
import { dayMonth, monthOf, periodAt } from "./weekly";
import { WeeklyForm } from "./WeeklyForm";
import { WeeklyHistory } from "./WeeklyHistory";

type Props = {
  today: string; dateKey: string; periods: WeeklyPeriod[]; self: boolean; direct: boolean; chosen?: string;
};

export function WeeklyCheckin({ today, dateKey, periods, self, direct, chosen }: Props) {
  const { profile, session } = useMember();
  const [dirty, setDirty] = useState(false);
  const initial = periodAt(periods, dateKey) ?? periodAt(periods, today);
  const selected = periods.find(period => period.startDateKey === chosen);
  const key = selected?.startDateKey ?? (direct ? dateKey : initial?.startDateKey ?? dateKey);
  const month = monthOf(key);
  const months = [...new Set(periods.map(item => monthOf(item.startDateKey)))].reverse();
  const weeks = periods.filter(item => monthOf(item.startDateKey) === month);
  const active = useIsMutating({ mutationKey: ["weekly", profile.id] });
  const query = useQuery({
    queryKey: ["weekly", profile.id, key, "week"],
    queryFn: () => session.progress.week(key),
  });

  function changeMonth(next: string) {
    if (next === month) return;
    const requested = periods.filter(period => monthOf(period.startDateKey) === next);
    const first = periodAt(requested, dateKey) ?? periodAt(requested, today) ?? requested.at(-1);
    if (first) router.setParams({ week: first.startDateKey });
  }

  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">{self ? "Chọn tuần theo dõi" : "Chọn kỳ báo cáo"}</Text>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Tháng">
          {months.map(value => (
            <Choice key={value} label={value.slice(5) + "/" + value.slice(0, 4)} selected={value === month}
              pair disabled={!!active || dirty} onPress={() => changeMonth(value)} />
          ))}
        </View>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Tuần">
          {weeks.map(period => {
            const range = dayMonth(period.rangeStartDateKey) + " – " + dayMonth(period.endDateKey);
            return (
              <Choice key={period.startDateKey} label={"Tuần " + period.index + "\n" + range}
                accessibilityLabel={"Tuần " + period.index + ", " + range}
                selected={key === period.startDateKey} pair disabled={!!active || dirty}
                onPress={() => router.setParams({ week: period.startDateKey })} />
            );
          })}
        </View>
        {!weeks.length && <Text style={type.label}>Tuần bắt đầu {dayMonth(key)}/{key.slice(0, 4)}</Text>}
        {dirty && <Text style={type.small}>Hãy lưu hoặc hủy thay đổi trước khi chuyển tuần.</Text>}
      </View>
      <TrackingResult query={query} loading={self ? "Đang tải số đo tuần…" : "Đang tải báo cáo tuần…"}>
        {week => (
          <>
            <WeeklyForm key={key} week={week} onDirty={setDirty} reload={() => { void query.refetch(); }}
              future={!!weeks.find(period => period.startDateKey === key && period.rangeStartDateKey > today)} />
            {week.checkinId && <WeeklyHistory key={key + "-history"} dateKey={key} />}
            {week.accessMode === "coaching" && week.checkinId && (
              <ReportComments key={week.checkinId} targetId={week.checkinId} weekly />
            )}
          </>
        )}
      </TrackingResult>
    </>
  );
}
