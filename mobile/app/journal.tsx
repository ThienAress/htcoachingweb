import { todayParams } from "@htcoaching/contracts";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { HabitList } from "../src/journal/HabitList";
import { WellnessForm } from "../src/journal/WellnessForm";
import { WeeklyCheckin } from "../src/journal/WeeklyCheckin";
import { Choice } from "../src/meals/fields";
import { ReportComments } from "../src/meals/MealComments";
import { type } from "../src/theme";
import { Page } from "../src/ui/controls";
import { dateTime, fullDate } from "../src/ui/dates";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader, TrackingResult } from "../src/ui/Tracking";
import { useVietnamToday } from "../src/ui/useVietnamToday";

const roles = { user: "Bạn", trainer: "Huấn luyện viên", admin: "Quản trị viên" };

function Activity({ dateKey }: { dateKey: string }) {
  const { profile, session } = useMember();
  const query = useQuery({
    queryKey: ["journal", profile.id, dateKey, "timeline"],
    queryFn: () => session.journal.timeline(dateKey),
  });
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Hoạt động trong ngày</Text>
      <TrackingResult query={query} loading="Đang tải hoạt động…">
        {items => !items.length ? <Text style={type.small}>Chưa có hoạt động trong ngày.</Text> : (
          items.map(event => (
            <View key={event.id}>
              <Text style={type.label}>{event.label}</Text>
              <Text style={type.small}>{event.actorRole && roles[event.actorRole] + " · "}{dateTime.format(new Date(event.at))}</Text>
            </View>
          ))
        )}
      </TrackingResult>
    </View>
  );
}

type JournalProps = { dateKey: string; direct: boolean; weekly: boolean; week?: string };

function JournalScreen({ dateKey, direct, weekly, week }: JournalProps) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const key = ["journal", profile.id, dateKey];
  // Giữ các biểu mẫu đã mở. Đích trên đường dẫn quyết định phần hiển thị mỗi lần bấm thông báo.
  const [openedBoth, setOpenedBoth] = useState(false);
  const dayOpened = !weekly || openedBoth;
  const weekOpened = weekly || openedBoth;
  function select(next: boolean) {
    if (next === weekly) return;
    setOpenedBoth(true);
    router.setParams({ panel: next ? "week" : "day" });
  }
  const query = useQuery({
    queryKey: [...key, "day"], queryFn: () => session.journal.day(dateKey), enabled: dayOpened,
  });
  const calendar = useQuery({
    queryKey: ["weekly", profile.id, "calendar"], queryFn: session.progress.periods, enabled: weekOpened,
  });
  const fetching = useIsFetching({ queryKey: weekly ? ["weekly", profile.id] : key });
  const mode = weekly ? calendar.data?.accessMode ?? query.data?.accessMode : query.data?.accessMode ?? calendar.data?.accessMode;
  function refresh() {
    void cache.invalidateQueries({ queryKey: key });
    void cache.invalidateQueries({ queryKey: ["weekly", profile.id] });
    void cache.invalidateQueries({ queryKey: ["comments", profile.id] });
  }
  return (
    <Page tab onRefresh={refresh} refreshing={!!mode && fetching > 0}>
      <TrackingHeader title="Nhật ký & thói quen" />
      <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Loại nhật ký">
        <Choice label="Nhật ký ngày" pair selected={!weekly} onPress={() => select(false)} />
        <Choice label={mode === "self_managed" ? "Số đo tuần" : "Báo cáo tuần"}
          pair selected={weekly} onPress={() => select(true)} />
      </View>
      {dayOpened && (
        <View style={[layout.stack, weekly && styles.hidden]}>
          <TrackingResult query={query} loading="Đang tải nhật ký ngày…">
            {day => (
              <>
                <Text style={type.label}>{fullDate.format(new Date(dateKey + "T12:00:00+07:00"))}</Text>
                <WellnessForm day={day} reload={refresh} />
                <HabitList day={day} reload={refresh} />
                {day.accessMode === "coaching" && (
                  <>
                    {!!day.journalId && <ReportComments key={day.journalId} targetId={day.journalId} />}
                    <Activity dateKey={dateKey} />
                  </>
                )}
              </>
            )}
          </TrackingResult>
        </View>
      )}
      {weekOpened && (
        <View style={[layout.stack, !weekly && styles.hidden]}>
          <TrackingResult query={calendar} loading="Đang tải các kỳ trong tháng…">
            {data => <WeeklyCheckin periods={data.periods} today={data.today} dateKey={dateKey}
              direct={direct} chosen={week} self={data.accessMode === "self_managed"} />}
          </TrackingResult>
        </View>
      )}
    </Page>
  );
}

export default function Journal() {
  const params = useLocalSearchParams<{ dateKey?: string; section?: string; panel?: string; week?: string }>();
  const today = useVietnamToday();
  const parsed = todayParams.safeParse({ dateKey: params.dateKey });
  const dateKey = parsed.success ? parsed.data.dateKey : today;
  const direct = params.section === "weekly" && parsed.success;
  const weekly = params.panel === "week" || (direct && params.panel !== "day");
  return <JournalScreen key={dateKey + String(direct)} dateKey={dateKey}
    direct={direct} weekly={weekly} week={params.week} />;
}

const styles = StyleSheet.create({ hidden: { display: "none" } });
