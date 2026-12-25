import type { BodyAssessment } from "@htcoaching/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { Chip, Segments } from "../ui/Inputs";
import { BottomSheet, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TrackingResult } from "../ui/Tracking";
import { BodyRegions, regions, type Region } from "./BodyRegions";
import { changeLabel, dayLabel, headLabel, withUnit } from "./chart";
import { MetricHead, type Change } from "./Metric";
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
const dateAndWeek = (record: BodyAssessment) =>
  dayLabel(record.measuredDateKey) + ", kỳ " + dayLabel(record.weekStartDateKey);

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
  const place = regions.find(([id]) => id === region)?.[1].toLowerCase();
  const title = (kind === "lean" ? "Khối nạc " : "Khối mỡ ") + place;
  function change(id: Region): Change | undefined {
    const after = current?.segments[id][metric] ?? null;
    const before = previous?.segments[id][metric] ?? null;
    if (!comparable || after === null || before === null) return undefined;
    const delta = after - before;
    return { text: changeLabel(delta, unit), good: kind === "lean" ? delta > 0 : delta < 0 };
  }
  function choose(value: string) {
    if (picker === "date") {
      setKey(value);
      if (compare === value) setCompare("previous");
    } else setCompare(value);
    setPicker(null);
  }
  const value = current.segments[region][metric];
  const before = previous?.segments[region][metric] ?? null;
  const custom = compare !== "previous" && compare !== "first";
  return (
    <>
      <Sheet>
        <ListRow title={"Lần đo " + dayLabel(current.measuredDateKey)} label="Chọn lần đo đang xem"
          hint={`Kỳ ${dayLabel(current.weekStartDateKey)}, ${current.deviceLabel ? "đo bằng " + current.deviceLabel : "chưa ghi thiết bị đo"}`}
          onPress={items.length > 1 ? () => setPicker("date") : undefined} />
        {!!current.note && <Text style={[type.body, styles.note]}>{current.note}</Text>}
      </Sheet>
      {items.length < 2 ? <Text style={type.small}>Cần ít nhất hai lần đo để so sánh.</Text> : (
        <View style={styles.group}>
          <Text style={type.heading} accessibilityRole="header">So sánh với</Text>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="So sánh với">
            <Chip label="Lần đo trước" selected={compare === "previous"} onPress={() => setCompare("previous")} />
            <Chip label="Lần đo đầu tiên" selected={compare === "first"} disabled={more} onPress={() => setCompare("first")} />
            <Chip label="Chọn lần khác" accessibilityLabel="Chọn lần đo khác" selected={custom}
              onPress={() => setPicker("compare")} />
          </View>
          <Text style={type.small}>
            {previous ? "Đang so với " + dateAndWeek(previous) + "." : "Chưa có lần đo trước phù hợp."}
            {more && " Tải hết lịch sử để chọn lần đo đầu tiên."}
          </Text>
          {previous && previous.deviceLabel !== current.deviceLabel && (
            <Text style={type.small}>Khác thiết bị hoặc nguồn đo. Hãy lưu ý khi đối chiếu khối lượng.</Text>
          )}
        </View>
      )}
      <View style={styles.group}>
        <Segments label="Giá trị hiển thị" value={unit} onChange={setUnit}
          options={[["kg", "Khối lượng", "Khối lượng (kg)"], ["%", "Mức tham chiếu", "So với mức tham chiếu (%)"]]} />
        <Segments label="Chỉ số" value={kind} onChange={setKind}
          options={[["lean", "Khối nạc"], ["fat", "Khối mỡ"]]} />
        {unit === "%" && (
          <Text style={type.small}>
            Mức tham chiếu của thiết bị có thể trên 100%. Chênh lệch bằng hiệu hai số trên phiếu đo.
            {previous && !comparable && " Không tính chênh lệch phần trăm khi khác thiết bị hoặc thiếu mức tham chiếu chung."}
          </Text>
        )}
      </View>
      <Sheet style={styles.figure}>
        <BodyRegions selected={region} onSelect={setRegion} change={change} value={id => {
          const amount = current.segments[id][metric];
          return amount === null ? "Chưa có" : withUnit(amount, unit);
        }} />
        <Text style={type.small}>Bụng là vùng thân trên phiếu đo.</Text>
      </Sheet>
      <View style={styles.group}>
        {value === null ? <Text style={type.heading} accessibilityRole="header">{title}</Text> : (
          <MetricHead label={title} value={headLabel(value, unit)} unit={unit} change={change(region)}
            hint={previous && before !== null ? "Lần so sánh " + withUnit(before, unit) + "." : undefined} />
        )}
        <TrendChart key={[year, kind, region, key, unit].join("-")} title={title} readings={history}
          format={amount => withUnit(amount, unit)} />
        {years.length > 1 && (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Năm đo">
            {years.map(item => <Chip key={item} label={item} selected={item === year} onPress={() => setYear(item)} />)}
          </View>
        )}
        {unit === "%" && <Text style={type.small}>Biểu đồ chỉ nối kết quả cùng thiết bị và mức tham chiếu.</Text>}
      </View>
      {picker && (
        <BottomSheet label="Chọn lần đo" close={() => setPicker(null)}>
          <Text style={type.title} accessibilityRole="header">{picker === "date" ? "Chọn lần đo" : "So sánh với"}</Text>
          <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Lần đo">
            {items.filter(item => picker === "date" || item !== current).map(item => (
              <Chip key={item.weekStartDateKey} soft label={dateAndWeek(item)} style={styles.option}
                selected={item === (picker === "date" ? current : previous)} onPress={() => choose(item.weekStartDateKey)} />
            ))}
          </View>
          <Action tone="link" label="Đóng" accessibilityLabel="Đóng chọn lần đo" onPress={() => setPicker(null)} />
        </BottomSheet>
      )}
    </>
  );
}

function useAssessments() {
  const { profile, session } = useMember();
  return useInfiniteQuery({
    queryKey: ["progress", profile.id, "composition"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => session.progress.assessments(pageParam),
    getNextPageParam: page => page.page * page.limit < page.total ? page.page + 1 : undefined,
  });
}
type Pages = NonNullable<ReturnType<typeof useAssessments>["data"]>;

function newestFirst(data: Pages) {
  const byWeek = new Map(data.pages.flatMap(page => page.items).map(item => [item.weekStartDateKey, item]));
  return [...byWeek.values()].sort((a, b) => b.measuredDateKey.localeCompare(a.measuredDateKey));
}

/** Dòng mô tả cho lối vào báo cáo, lấy từ cùng dữ liệu với báo cáo. */
export function useLatestAssessment() {
  const query = useAssessments();
  if (query.isPending) return "Đang tải báo cáo…";
  if (query.isError) return "Kết quả đo HLV gửi cho bạn";
  const latest = newestFirst(query.data)[0];
  return latest ? "Báo cáo mới nhất ngày " + dayLabel(latest.measuredDateKey).slice(0, 5) : "HLV chưa gửi kết quả đo nào";
}

export function AssessmentReport() {
  const query = useAssessments();
  return (
    <TrackingResult part query={query} loading="Đang tải kết quả đo…">
      {data => (
        <>
          <Published items={newestFirst(data)} more={query.hasNextPage} />
          {query.hasNextPage && <Action label="Tải thêm lần đo" disabled={query.isFetching} busy={query.isFetchingNextPage}
            onPress={() => { void query.fetchNextPage(); }} />}
        </>
      )}
    </TrackingResult>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { paddingHorizontal: 16, paddingBottom: 16 },
  figure: { padding: 16, gap: 12 },
  option: { alignItems: "flex-start", borderRadius: 14, minHeight: 52 },
});
