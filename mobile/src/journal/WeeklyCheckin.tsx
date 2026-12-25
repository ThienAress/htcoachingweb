import type { WeeklyPeriod } from "@htcoaching/contracts";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { TrackingResult } from "../ui/Tracking";
import { PeriodPicker } from "./PeriodPicker";
import { dayMonth } from "./weekly";
import { WeeklyForm } from "./WeeklyForm";
import { WeeklyHistory } from "./WeeklyHistory";

type Props = { today: string; weekKey: string; period?: WeeklyPeriod; periods: WeeklyPeriod[]; self: boolean };

export function WeeklyCheckin({ today, weekKey, period, periods, self }: Props) {
  const c = useTheme();
  const { profile, session } = useMember();
  const [dirty, setDirty] = useState(false);
  const [picking, setPicking] = useState(false);
  const active = useIsMutating({ mutationKey: ["weekly", profile.id] });
  const query = useQuery({
    queryKey: ["weekly", profile.id, weekKey, "week"],
    queryFn: () => session.progress.week(weekKey),
  });
  const blocked = !!active || dirty;
  const hint = dirty ? "Hãy lưu hoặc hủy thay đổi trước khi chuyển tuần."
    : !period ? "Tuần bắt đầu " + dayMonth(weekKey) + "/" + weekKey.slice(0, 4)
      : query.data?.revision === 0 ? "Chưa có số đo tuần này." : "";
  return (
    <>
      <View style={styles.title}>
        <View style={layout.fill}>
          <Text style={type.heading} accessibilityRole="header">Số đo</Text>
          {!!hint && <Text style={type.small}>{hint}</Text>}
        </View>
        <Action small label="Đổi tuần" disabled={blocked} onPress={() => setPicking(true)}
          icon={<CalendarDays size={20} color={blocked ? c.secondary : c.text} />} />
      </View>
      {picking && <PeriodPicker periods={periods} value={weekKey} close={() => setPicking(false)}
        onChange={week => router.setParams({ week })} />}
      <TrackingResult query={query} loading={self ? "Đang tải số đo tuần…" : "Đang tải báo cáo tuần…"}>
        {week => (
          <>
            <WeeklyForm key={weekKey} week={week} onDirty={setDirty} reload={() => { void query.refetch(); }}
              future={!!period && period.rangeStartDateKey > today} />
            {week.checkinId && <WeeklyHistory key={weekKey + "-history"} dateKey={weekKey} />}
            {week.accessMode === "coaching" && week.checkinId && (
              <ReportComments key={week.checkinId} targetId={week.checkinId} weekly flat />
            )}
          </>
        )}
      </TrackingResult>
    </>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: 12 },
});
