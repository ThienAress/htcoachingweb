import type { BodyAssessment } from "@htcoaching/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice } from "../meals/fields";
import { color, space, type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { TrackingResult } from "../ui/Tracking";
import { BodyRegions, regions, type Region } from "./BodyRegions";
import { dayLabel, numberLabel } from "./chart";
import { TrendChart } from "./TrendChart";

type Unit = "kg" | "%";
type Kind = "lean" | "fat";
const fields = {
  kg: { lean: "leanKg", fat: "fatKg" },
  "%": { lean: "leanReferencePercent", fat: "fatReferencePercent" },
} as const;

function compatible(a: BodyAssessment, b: BodyAssessment) {
  return !!a.deviceLabel && a.deviceLabel === b.deviceLabel &&
    !!a.referenceBasis && a.referenceBasis === b.referenceBasis;
}
const measured = (value: number | null, unit: Unit) => value === null ? "—" : numberLabel(value) + " " + unit;
function delta(after: number | null, before: number | null, unit: Unit) {
  if (before === null || after === null) return "—";
  const amount = after - before;
  return (amount > 0 ? "+" : "") + numberLabel(amount) + (unit === "%" ? "%" : " kg");
}
const dateAndWeek = (record: BodyAssessment) =>
  dayLabel(record.measuredDateKey) + " · kỳ " + dayLabel(record.weekStartDateKey);

type CompareProps = { items: BodyAssessment[]; more: boolean };

export function Published({ items, more }: CompareProps) {
  const [key, setKey] = useState("");
  const [compare, setCompare] = useState("previous");
  const [picker, setPicker] = useState<"date" | "compare" | null>(null);
  const [unit, setUnit] = useState<Unit>("kg");
  const [kind, setKind] = useState<Kind>("lean");
  const [region, setRegion] = useState<Region>("trunk");
  const [selectedYear, setYear] = useState("");
  const current = items.find(item => item.weekStartDateKey === key) ?? items[0];
  if (!current) return <Text style={type.body}>Chưa có kết quả đo được gửi.</Text>;
  const compared = compare === "previous" ? items[items.indexOf(current) + 1]
    : compare === "first" ? items.at(-1) : items.find(item => item.weekStartDateKey === compare);
  const previous = compared === current ? undefined : compared;
  const comparable = unit === "kg" || !!previous && compatible(current, previous);
  const metric = fields[unit][kind];
  const years = [...new Set(items.map(item => item.measuredDateKey.slice(0, 4)))];
  const year = years.includes(selectedYear) ? selectedYear : years[0];
  const history = items.filter(item => item.measuredDateKey.slice(0, 4) === year).map(item => ({
    dateKey: item.measuredDateKey,
    value: unit === "%" && !compatible(current, item) ? null : item.segments[region][metric],
  }));
  const name = kind === "lean" ? "Khối nạc" : "Khối mỡ";
  const title = name + " · " + regions.find(([id]) => id === region)?.[1].toLowerCase();
  function choose(value: string) {
    if (picker === "date") {
      setKey(value);
      if (compare === value) setCompare("previous");
    } else setCompare(value);
    setPicker(null);
  }
  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Lần đo đang xem</Text>
        <Action label={dateAndWeek(current)} accessibilityLabel="Chọn lần đo đang xem"
          onPress={() => setPicker(picker === "date" ? null : "date")} />
        <Text style={type.body}>Thiết bị hoặc nguồn đo · {current.deviceLabel || "Chưa ghi"}</Text>
        {!!current.note && <Text style={type.body}>{current.note}</Text>}
        {items.length < 2 ? <Text style={type.small}>Cần ít nhất hai lần đo để so sánh.</Text> : (
          <>
            <Text style={type.label}>So sánh với</Text>
            <View style={layout.row}>
              <Choice label="Lần đo trước" pair selected={compare === "previous"}
                onPress={() => { setCompare("previous"); setPicker(null); }} />
              <Choice label="Lần đo đầu tiên" pair selected={compare === "first"} disabled={more}
                onPress={() => { setCompare("first"); setPicker(null); }} />
            </View>
            {more && <Text style={type.small}>Tải hết lịch sử để chọn lần đo đầu tiên.</Text>}
            <Action label="Chọn lần đo khác" onPress={() => setPicker(picker === "compare" ? null : "compare")} />
            <Text style={type.small}>{previous ? "So với " + dateAndWeek(previous) : "Chưa có lần đo trước phù hợp."}</Text>
          </>
        )}
        {picker && items.filter(item => item !== current).map(item => (
          <Action key={item.weekStartDateKey} label={dateAndWeek(item)} onPress={() => choose(item.weekStartDateKey)} />
        ))}
        {previous && previous.deviceLabel !== current.deviceLabel && (
          <Text style={type.body}>Khác thiết bị hoặc nguồn đo. Hãy lưu ý khi đối chiếu khối lượng.</Text>
        )}
      </View>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Phân bố thành phần cơ thể</Text>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Giá trị hiển thị">
          <Choice label="Khối lượng (kg)" pair selected={unit === "kg"} onPress={() => setUnit("kg")} />
          <Choice label="So với mức tham chiếu (%)" pair selected={unit === "%"} onPress={() => setUnit("%")} />
        </View>
        {unit === "%" && (
          <>
            <Text style={type.small}>Mức tham chiếu của thiết bị có thể trên 100%. Chênh lệch bằng hiệu hai số trên phiếu đo.</Text>
            {previous && !comparable && <Text style={type.body}>
              Không tính chênh lệch phần trăm khi khác thiết bị hoặc thiếu mức tham chiếu chung.
            </Text>}
          </>
        )}
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Chỉ số lịch sử">
          <Choice label="Khối nạc" pair selected={kind === "lean"} onPress={() => setKind("lean")} />
          <Choice label="Khối mỡ" pair selected={kind === "fat"} onPress={() => setKind("fat")} />
        </View>
        <BodyRegions selected={region} onSelect={setRegion} />
        <Text style={type.small}>Chọn vùng trên hình hoặc trong danh sách để xem lịch sử. Bụng là vùng thân trên phiếu đo.</Text>
        {regions.map(([id, label]) => {
          const before = previous?.segments[id][metric] ?? null;
          const after = current.segments[id][metric];
          return (
            <View style={styles.region} key={id}>
              <View style={layout.row}>
                <Text style={id === region ? layout.accent : type.label}>{label}</Text>
                <Text style={type.label}>{measured(after, unit)}</Text>
              </View>
              {previous && <Text style={type.small}>
                Trước {measured(before, unit)} · Thay đổi {comparable ? delta(after, before, unit) : "—"}
              </Text>}
            </View>
          );
        })}
      </View>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Lịch sử {title.toLowerCase()}</Text>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Năm đo">
          {years.map(value => <Choice key={value} label={value} selected={value === year} onPress={() => setYear(value)} />)}
        </View>
        {unit === "%" && <Text style={type.small}>Biểu đồ chỉ nối kết quả cùng thiết bị và mức tham chiếu.</Text>}
        <TrendChart key={[year, kind, region, key, unit].join("-")} title={title} readings={history}
          format={value => measured(value, unit)} />
      </View>
    </>
  );
}

export function AssessmentReport() {
  const { profile, session } = useMember();
  const query = useInfiniteQuery({
    queryKey: ["progress", profile.id, "composition"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => session.progress.assessments(pageParam),
    getNextPageParam: page => page.page * page.limit < page.total ? page.page + 1 : undefined,
  });
  return (
    <TrackingResult query={query} loading="Đang tải kết quả đo…">
      {data => {
        const byWeek = new Map(data.pages.flatMap(page => page.items).map(item => [item.weekStartDateKey, item]));
        const items = [...byWeek.values()].sort((a, b) => b.measuredDateKey.localeCompare(a.measuredDateKey));
        return (
          <>
            <Published items={items} more={query.hasNextPage} />
            {query.hasNextPage && <Action label="Tải thêm lần đo" disabled={query.isFetching} busy={query.isFetchingNextPage}
              onPress={() => { void query.fetchNextPage(); }} />}
          </>
        );
      }}
    </TrackingResult>
  );
}

const styles = StyleSheet.create({
  region: { paddingVertical: space.sm, borderTopWidth: 1, borderColor: color.border },
});
