import type { Progress, ProgressDays } from "@htcoaching/contracts";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { Choice } from "../src/meals/fields";
import { AssessmentReport } from "../src/progress/AssessmentReport";
import { dayLabel, withUnit } from "../src/progress/chart";
import { Compliance } from "../src/progress/Compliance";
import { BodyCharts, WellnessCharts } from "../src/progress/ProgressCharts";
import { type } from "../src/theme";
import { Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader, TrackingResult } from "../src/ui/Tracking";

const sections = [
  ["compliance", "Mức độ thực hiện"], ["body", "Số đo cơ thể"],
  ["wellness", "Sức khỏe trung bình"], ["composition", "Phân bố thành phần cơ thể"],
] as const;
type Section = typeof sections[number][0];
const ranges = { 7: "7 ngày", 30: "30 ngày", 90: "3 tháng", 180: "6 tháng" };
const daily: ProgressDays[] = [7, 30, 90];
const body: ProgressDays[] = [30, 90, 180];
const daysFor = (key: Section) => key === "body" || key === "composition" ? body : daily;

function Snapshot({ data }: { data: Progress }) {
  const { range, bodyProgress, compliance, wellness } = data;
  const weight = bodyProgress.weightKg.current?.value;
  const sleep = wellness.sleepHours.average;
  const hasData = Object.values(compliance).some(row => row.percent !== null)
    || Object.values(bodyProgress).some(row => row.current) || wellness.daily.length > 0;
  return (
    <View style={layout.stack}>
      <Text style={type.label}>{dayLabel(range.startDateKey)} – {dayLabel(range.endDateKey)}</Text>
      {!hasData && <Text style={type.body}>Chưa có dữ liệu tiến trình trong khoảng này.</Text>}
      <View style={layout.row}>
        {weight != null && (
          <View>
            <Text style={type.small}>Cân nặng gần nhất</Text>
            <Text style={type.title}>{withUnit(weight, "kg")}</Text>
          </View>
        )}
        {sleep !== null && (
          <View>
            <Text style={type.small}>Ngủ trung bình</Text>
            <Text style={type.title}>{withUnit(sleep, "giờ")}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function ProgressRoute() {
  const params = useLocalSearchParams<{ section?: string }>();
  const section = sections.find(([key]) => key === params.section)?.[0] ?? "body";
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [days, setDays] = useState<ProgressDays>(30);
  const key = ["progress", profile.id];
  const query = useQuery({ queryKey: [...key, days], queryFn: () => session.progress.summary(days) });
  const fetching = useIsFetching({ queryKey: key });
  const self = query.data?.accessMode === "self_managed";
  const active = self && section === "composition" ? "body" : section;
  function choose(next: Section) {
    setDays(value => daysFor(next).includes(value) ? value : value === 7 ? 30 : 90);
    router.setParams({ section: next });
  }
  return (
    <Page tab refreshing={!!query.data && fetching > 0} onRefresh={() => {
      void cache.invalidateQueries({ queryKey: key });
    }}>
      <TrackingHeader title="Tiến trình cơ thể" />
      <TrackingResult query={query} loading="Đang tải tiến trình…">
        {data => (
          <>
            <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Báo cáo tiến trình">
              {sections.filter(([value]) => !self || value !== "composition").map(([value, label]) => (
                <Choice key={value} label={label} pair selected={value === active} onPress={() => choose(value)} />
              ))}
            </View>
            {active !== "composition" && (
              <>
                <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Khoảng thời gian">
                  {daysFor(active).map(value => (
                    <Choice key={value} label={ranges[value]} selected={days === value} onPress={() => setDays(value)} />
                  ))}
                </View>
                <Snapshot data={data} />
              </>
            )}
            {active === "compliance" && <Compliance data={data} />}
            {active === "body" && <BodyCharts body={data.bodyProgress} self={self} />}
            {active === "wellness" && <WellnessCharts wellness={data.wellness} />}
            {active === "composition" && !self && <AssessmentReport />}
          </>
        )}
      </TrackingResult>
    </Page>
  );
}
