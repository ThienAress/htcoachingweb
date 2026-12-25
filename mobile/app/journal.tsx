import { todayParams } from "@htcoaching/contracts";
import X from "lucide-react-native/icons/x";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { HabitList } from "../src/journal/HabitList";
import { WellnessForm } from "../src/journal/WellnessForm";
import { WeeklyCheckin } from "../src/journal/WeeklyCheckin";
import { openedPeriod, periodText } from "../src/journal/weekly";
import { ReportComments } from "../src/meals/MealComments";
import { type, useTheme } from "../src/theme";
import { Page } from "../src/ui/controls";
import { dateTime, dayTitle } from "../src/ui/dates";
import { Segments } from "../src/ui/Inputs";
import { layout } from "../src/ui/QueryContent";
import { IconButton, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { TrackingResult } from "../src/ui/Tracking";
import { useVietnamToday } from "../src/ui/useVietnamToday";

const roles = { user: "Bạn", trainer: "Huấn luyện viên", admin: "Quản trị viên" };

function Activity({ dateKey }: { dateKey: string }) {
  const { profile, session } = useMember();
  const query = useQuery({
    queryKey: ["journal", profile.id, dateKey, "timeline"],
    queryFn: () => session.journal.timeline(dateKey),
  });
  if (query.data?.length === 0) return null;
  return (
    <View style={layout.stack}>
      <Text style={type.heading} accessibilityRole="header">Hoạt động trong ngày</Text>
      <TrackingResult part query={query} loading="Đang tải hoạt động…">
        {items => items.map(event => (
            <View key={event.id}>
              <Text style={type.label}>{event.label}</Text>
              <Text style={type.small}>{event.actorRole && roles[event.actorRole] + ", "}{dateTime.format(new Date(event.at))}</Text>
            </View>
        ))}
      </TrackingResult>
    </View>
  );
}

type JournalProps = { dateKey: string; today: string; direct: boolean; weekly: boolean; week?: string };

function JournalScreen({ dateKey, today, direct, weekly, week }: JournalProps) {
  const c = useTheme();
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
  const self = mode === "self_managed";
  const opened = calendar.data && openedPeriod(calendar.data.periods, { dateKey, today: calendar.data.today, direct, chosen: week });
  const heading = weekly ? self ? "Số đo tuần" : "Báo cáo tuần" : "Nhật ký";
  const date = dayTitle.format(new Date(dateKey + "T12:00:00+07:00"));
  return (
    <Page tab edge onRefresh={refresh} refreshing={!!mode && fetching > 0}>
      <View style={styles.header}>
        <View style={layout.fill}>
          <Text style={type.screen} accessibilityRole="header">{heading}</Text>
          <Text style={type.small}>{weekly ? opened?.period ? periodText(opened.period) : " " : date}</Text>
        </View>
        <IconButton label="Đóng" onPress={() => router.canGoBack() ? router.back() : router.replace("/")}>
          <X size={22} color={c.text} />
        </IconButton>
      </View>
      <View style={styles.switch}>
        <Segments label="Loại nhật ký" value={weekly ? "week" : "day"} onChange={value => select(value === "week")}
          options={[["day", dateKey === today ? "Hôm nay" : "Trong ngày", "Nhật ký ngày"], ["week", self ? "Số đo tuần" : "Báo cáo tuần"]]} />
      </View>
      <Sheet one flat>
        {dayOpened && (
          <View style={[styles.form, weekly && styles.hidden]}>
            <TrackingResult query={query} loading="Đang tải nhật ký ngày…">
              {day => (
                <>
                  <WellnessForm day={day} reload={refresh}><HabitList day={day} reload={refresh} /></WellnessForm>
                  {day.accessMode === "coaching" && (
                    <>
                      {!!day.journalId && <ReportComments key={day.journalId} targetId={day.journalId} flat />}
                      <Activity dateKey={dateKey} />
                    </>
                  )}
                </>
              )}
            </TrackingResult>
          </View>
        )}
        {weekOpened && (
          <View style={[styles.form, !weekly && styles.hidden]}>
            <TrackingResult query={calendar} loading="Đang tải các kỳ trong tháng…">
              {data => {
                const { key: weekKey, period } = openedPeriod(data.periods, { dateKey, today: data.today, direct, chosen: week });
                return <WeeklyCheckin periods={data.periods} today={data.today} weekKey={weekKey} period={period}
                  self={data.accessMode === "self_managed"} />;
              }}
            </TrackingResult>
          </View>
        )}
      </Sheet>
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
  return <JournalScreen key={dateKey + String(direct)} dateKey={dateKey} today={today}
    direct={direct} weekly={weekly} week={params.week} />;
}

const styles = StyleSheet.create({
  hidden: { display: "none" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 12 },
  switch: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  form: { gap: 24 },
});
