import type { Training } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ClipboardCheck from "lucide-react-native/icons/clipboard-check";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import Video from "lucide-react-native/icons/video";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { useAssessmentVisible } from "../src/selfAssessment/access";
import { font, type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page, Skeleton } from "../src/ui/controls";
import { hour, shortDate, vietnamDateKey } from "../src/ui/dates";
import { Pager } from "../src/ui/QueryContent";
import { BottomSheet, Header, IconButton, ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { muscleLabel } from "../src/workouts/labels";
import { UpcomingSession } from "../src/workouts/UpcomingSession";
import { WorkoutDate } from "../src/workouts/WorkoutDate";

const pageSize = 5;
const links = [
  { label: "Giáo án của tôi", path: "/workout-plans", Icon: ClipboardList },
  { label: "Thư viện bài tập", path: "/exercises", Icon: Dumbbell },
  { label: "Bài tập trực tuyến", path: "/online-workouts", Icon: Video },
] as const;
const assessment = { label: "Đánh giá bản thân", path: "/self-assessment", Icon: ClipboardCheck } as const;

function TrainingShortcuts() {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const schedule = { label: "Lịch tập", path: "/training-schedule", Icon: CalendarDays } as const;
  return (
    <>
      <IconButton label="Lối tắt tập luyện" onPress={() => setOpen(true)} style={{ backgroundColor: "transparent" }}>
        <Ellipsis color={c.text} size={24} />
      </IconButton>
      {open && (
        <BottomSheet label="Tập luyện" close={() => setOpen(false)} backdropColor={c.shade}>
          {[schedule, ...links].map(({ label, path, Icon }) => (
            <ListRow key={path} title={label} flat leading={<Icon color={c.primary} size={24} />}
              onPress={() => { setOpen(false); router.push(path); }} />
          ))}
        </BottomSheet>
      )}
    </>
  );
}

function Package({ item, details }: { item: Training["packages"][number]; details: boolean }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { sessions, totalSessions } = item;
  const used = sessions !== null && totalSessions !== null ? totalSessions - sessions : null;
  const [expanded, setExpanded] = useState(false);
  const stacked = width / fontScale < 350;
  const showTotal = details || expanded || sessions === null;

  return (
    <Sheet style={styles.package}>
      <Pressable onPress={() => setExpanded(!expanded)} disabled={details || sessions === null || totalSessions === null}
        accessibilityRole="button" accessibilityState={{ expanded: showTotal }} style={{ minHeight: 48 }}>
        <View style={!stacked && styles.summary}>
          <View style={{ maxWidth: "100%" }}>
            <Text style={[type.label, { color: c.text }]}>{item.package}</Text>
            {used !== null && <Text style={type.small}>Đã tập {used} buổi</Text>}
          </View>
          {sessions !== null && (
            <View style={styles.remaining}>
              <Text style={[type.title, { fontSize: 40, lineHeight: 46, color: c.text }]}>{sessions}</Text>
              <Text style={[type.body, { color: c.secondary }]}>buổi còn lại</Text>
            </View>
          )}
        </View>
        {used !== null && totalSessions !== null && totalSessions > 0 && (
          <View accessibilityRole="progressbar" accessibilityLabel="Số buổi đã tập"
            accessibilityValue={{ min: 0, max: totalSessions, now: used }}
            style={[styles.bar, { backgroundColor: totalSessions > 40 ? c.muted : undefined }]}>
            {totalSessions > 40 ? (
              <View style={{ width: `${Math.max(0, used) / totalSessions * 100}%`, backgroundColor: c.brand }} />
            ) : Array.from({ length: totalSessions }, (_, index) => (
              <View key={index} style={{ flex: 1, borderRadius: 3, backgroundColor: index < used ? c.brand : c.muted }} />
            ))}
          </View>
        )}
        {showTotal && totalSessions !== null && (
          <View style={{ marginTop: 8, flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Text style={type.small}>Tổng buổi: {totalSessions} buổi</Text>
            {sessions !== null && <Text style={type.small}>Còn lại: {sessions} buổi</Text>}
          </View>
        )}
      </Pressable>
    </Sheet>
  );
}

function History({ data, details }: { data: Training; details: boolean }) {
  const c = useTheme();
  const [current, setCurrent] = useState(1);
  const [expanded, setExpanded] = useState<number>();
  const count = Math.max(1, Math.ceil(data.checkins.length / pageSize));
  const page = Math.min(current, count);
  const start = (page - 1) * pageSize;

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.historyTitle}>
        <Text style={[type.title, { color: c.text }]} accessibilityRole="header">Đã check-in</Text>
        <Text style={[type.body, { color: c.secondary }]}>
          {details ? "Tổng lượt check-in: " + data.total : data.total + " buổi"}
        </Text>
      </View>
      {details && <Text style={type.small}>Hiển thị {data.checkins.length} buổi gần nhất.</Text>}
      {!data.checkins.length && <Text style={type.body}>Chưa có lịch sử tập luyện.</Text>}
      <Sheet style={{ borderRadius: 22 }}>
        {data.checkins.slice(start, start + pageSize).map((item, index) => {
          const date = new Date(item.time);
          const show = details || expanded === start + index;
          return (
            <ListRow key={start + index} divider={index > 0} title={muscleLabel(item.muscle) || item.package}
              hint={[hour.format(date), item.note].filter(Boolean).join(", ")}
              leading={<WorkoutDate day={vietnamDateKey(date)} />} trailing={false}
              label={[shortDate.format(date), item.muscle, item.package].filter(Boolean).join(", ")}
              onPress={details ? undefined : () => setExpanded(show ? undefined : start + index)}>
              {show && (
                <>
                  <Text style={type.small}>{shortDate.format(date)}, {item.package}</Text>
                  {item.remainingSessions !== null && <Text style={type.small}>Còn lại: {item.remainingSessions} buổi</Text>}
                </>
              )}
            </ListRow>
          );
        })}
      </Sheet>
      <Pager page={page} count={count} onPage={setCurrent} />
    </View>
  );
}

export default function TrainingScreen() {
  const { profile, session } = useMember();
  const c = useTheme();
  const cache = useQueryClient();
  const { fontScale, height } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const query = useQuery({
    ...sessionRead, queryKey: ["training", profile.id], queryFn: () => session.customer.training(),
  });
  const data = readable(query);
  const sideBySide = width / fontScale >= 350;
  const details = !!data && data.total > data.checkins.length;
  const assessing = useAssessmentVisible(!!data && data.packages.every(item => !item.sessions));

  function refresh() {
    void query.refetch();
    for (const group of ["schedule", "workout-plans", "online-workouts", "prompt-eligibility"]) {
      void cache.invalidateQueries({ queryKey: [group, profile.id] });
    }
  }

  if (query.error && !data) {
    return (
      <Page tab edge refreshing={query.isRefetching} onRefresh={refresh}>
        <Header title="Tập luyện" back={false} style={{ paddingTop: 25, paddingBottom: 9 }} actions={<TrainingShortcuts />} />
        <View style={{ paddingTop: height / fontScale < 620 ? 8 : 96, paddingHorizontal: 20 }}>
          <ReadStatus query={query} loading="Đang tải lịch sử tập luyện…" errorTitle="Chưa tải được lịch tập"
            offlineHint="Kiểm tra mạng rồi thử lại. Lịch đã đặt của bạn không bị mất." />
        </View>
      </Page>
    );
  }

  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={refresh}>
      <Header title="Tập luyện" back={false} actions={
        <IconButton label="Lịch tập" onPress={() => router.push("/training-schedule")}>
          <CalendarDays size={22} color={c.text} />
        </IconButton>
      } />
      <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.content}>
        {(data || query.isPending) && (width > 0 && data ? <UpcomingSession /> : <Skeleton height={300} radius={26} />)}
        {(query.isPending || query.error) && <ReadStatus part query={query} loading="Đang tải lịch sử tập luyện…" />}
        {data && (
          <View style={{ gap: 12 }}>
            {(details || data.packages.length > 1) && <Text style={type.title} accessibilityRole="header">Gói tập của tôi</Text>}
            {!data.packages.length && <Text style={type.body}>Chưa có gói tập nào.</Text>}
            {data.packages.map((item, index) => <Package key={index} item={item} details={details} />)}
          </View>
        )}
        <View style={{ flexDirection: sideBySide ? "row" : "column", flexWrap: sideBySide ? "wrap" : "nowrap", gap: 12 }}>
          {[...(assessing ? [assessment] : []), ...links].map(({ label, path, Icon }) => (
            <Pressable key={path} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(path)}
              style={({ pressed }) => [styles.link, sideBySide && styles.half, { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 }]}>
              <Icon color={c.primary} size={24} />
              <Text style={[type.body, { color: c.text, flex: 1, fontFamily: font.semibold }]}>
                {label.replace(/ (\S+)$/, "\u00a0$1")}
              </Text>
            </Pressable>
          ))}
        </View>
        {data && <History data={data} details={details} />}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 24, paddingHorizontal: 16, paddingBottom: 20 },
  package: { borderRadius: 22, paddingVertical: 18, paddingHorizontal: 20 },
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 8 },
  remaining: { flexDirection: "row", alignItems: "baseline", gap: 6, flexWrap: "wrap" },
  bar: { marginTop: 14, borderRadius: 3, overflow: "hidden", height: 26, flexDirection: "row", gap: 4 },
  link: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14,
    borderRadius: 18, minHeight: 72 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: "40%" },
  historyTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 4, flexWrap: "wrap" },
});
