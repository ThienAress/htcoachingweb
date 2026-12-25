import type { Progress, ProgressDays } from "@htcoaching/contracts";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, View, type ScrollView } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { AssessmentReport, useLatestAssessment } from "../src/progress/AssessmentReport";
import { Compliance } from "../src/progress/Compliance";
import { BodyCharts, WellnessCharts } from "../src/progress/ProgressCharts";
import { type, useTheme } from "../src/theme";
import { Action, Page } from "../src/ui/controls";
import { Chip, Segments } from "../src/ui/Inputs";
import { Header } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { TrackingResult } from "../src/ui/Tracking";

const sections = [
  ["body", "Số đo", "Số đo cơ thể"], ["compliance", "Thực hiện", "Mức độ thực hiện"],
  ["wellness", "Sức khỏe", "Sức khỏe trung bình"],
] as const;
type Section = typeof sections[number][0];
const ranges = { 7: "7 ngày", 30: "30 ngày", 90: "3 tháng", 180: "6 tháng" };
const daily: ProgressDays[] = [7, 30, 90];
const body: ProgressDays[] = [30, 90, 180];
const daysFor = (key: Section) => key === "body" ? body : daily;

const hasData = ({ bodyProgress, compliance, wellness }: Progress) =>
  Object.values(compliance).some(row => row.percent !== null)
    || Object.values(bodyProgress).some(row => row.current) || wellness.daily.length > 0;

function CompositionCard({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  const hint = useLatestAssessment();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Phân bố thành phần cơ thể" accessibilityHint={hint}
      onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: c.panel }, pressed && { opacity: 0.8 }]}>
      <ClipboardList size={28} color={c.brand} />
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { color: c.white }]}>Phân bố thành phần cơ thể</Text>
        <Text style={[type.small, { color: c.onInk }]}>{hint}</Text>
      </View>
      <ChevronRight size={20} color={c.onInk} />
    </Pressable>
  );
}

export default function ProgressRoute() {
  const params = useLocalSearchParams<{ section?: string }>();
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [days, setDays] = useState<ProgressDays>(30);
  // Mở báo cáo từ thẻ trong màn thì quay lại màn này; mở từ thông báo thì quay lại thông báo.
  const [opened, setOpened] = useState(false);
  const key = ["progress", profile.id];
  const query = useQuery({ queryKey: [...key, days], queryFn: () => session.progress.summary(days) });
  const fetching = useIsFetching({ queryKey: key });
  const self = query.data?.accessMode === "self_managed";
  const report = params.section === "composition" && !self;
  const section = sections.find(([value]) => value === params.section)?.[0] ?? "body";
  const top = () => scroll.current?.scrollTo({ y: 0 });
  function choose(next: Section) {
    setDays(value => daysFor(next).includes(value) ? value : value === 7 ? 30 : 90);
    setOpened(false);
    router.setParams({ section: next });
  }
  const range = (
    <View style={styles.ranges} accessibilityRole="radiogroup" accessibilityLabel="Khoảng thời gian">
      {daysFor(section).map(value => (
        <Chip key={value} label={ranges[value]} selected={days === value} style={styles.range} onPress={() => setDays(value)} />
      ))}
    </View>
  );
  return (
    <Page tab edge scrollRef={scroll} refreshing={!!query.data && fetching > 0} onRefresh={() => {
      void cache.invalidateQueries({ queryKey: key });
    }}>
      <Header title={report ? "Phân bố thành phần cơ thể" : "Tiến trình"} onBack={report && opened ? () => choose("body") : undefined} />
      <View style={styles.body}>
        {!report && (
          <Segments label="Báo cáo tiến trình" value={section} onChange={choose} options={sections} />
        )}
        <TrackingResult query={query} loading="Đang tải tiến trình…">
          {data => report ? <AssessmentReport /> : (
            <>
              {section === "compliance" && <>{range}<Compliance data={data} /></>}
              {section === "body" && <BodyCharts body={data.bodyProgress} self={self} onPick={top}>{range}</BodyCharts>}
              {section === "wellness" && <WellnessCharts wellness={data.wellness} onPick={top}>{range}</WellnessCharts>}
              {!hasData(data) && (
                <View style={{ gap: 12 }}>
                  <Text style={type.body}>Chưa có dữ liệu tiến trình trong khoảng này.</Text>
                  <Action label="Ghi nhật ký" onPress={() => router.push("/journal")} />
                </View>
              )}
              {section === "body" && !self && <CompositionCard onPress={() => {
                setOpened(true);
                router.setParams({ section: "composition" });
                top();
              }} />}
            </>
          )}
        </TrackingResult>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 20, paddingTop: 4 },
  ranges: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  range: { flexGrow: 1, flexBasis: "28%", paddingHorizontal: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 22, paddingVertical: 18, paddingHorizontal: 20, minHeight: 80 },
});
