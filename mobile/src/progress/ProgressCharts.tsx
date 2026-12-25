import type { Progress } from "@htcoaching/contracts";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { measures } from "../journal/weekly";
import { goals, optionIndex, optionValue, ratings, type Rating } from "../journal/wellness";
import { type, useTheme } from "../theme";
import { ListRow, Sheet } from "../ui/Surfaces";
import { amountLabel, changeLabel, dayLabel, headLabel, withUnit } from "./chart";
import { MetricHead, MetricRow, type Change } from "./Metric";
import { TrendChart } from "./TrendChart";
import { Text } from "../ui/Text";

type Body = Progress["bodyProgress"];
type Slots = { children?: ReactNode; onPick?: () => void };
const bodyFields = [
  ...measures.slice(0, 4), { key: "waistHipRatio", label: "Tỷ lệ eo và hông", unit: "" } as const,
  ...measures.slice(4),
];

/** Xanh khi số đi theo hướng khỏe hơn. Tăng cân có thể là mục tiêu nên chỉ để màu trung tính. */
function bodyChange(key: keyof Body, delta: number | null, unit: string): Change | undefined {
  if (delta === null) return undefined;
  return { text: changeLabel(delta, unit), good: key === "skeletalMusclePercent" ? delta > 0 : delta < 0 };
}

function BodyHistory({ body }: { body: Body }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const rows = new Map<string, { date: string; fields: string[] }>();
  for (const { key, label, unit } of bodyFields) {
    for (const point of body[key].series) {
      const row = rows.get(point.dateKey) ?? { date: point.periodStartDateKey, fields: [] as string[] };
      row.fields.push(label.toLowerCase() + " " + withUnit(point.value, unit));
      rows.set(point.dateKey, row);
    }
  }
  if (!rows.size) return null;
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <Sheet>
      <ListRow title="Lịch sử số đo" label={open ? "Ẩn lịch sử số đo" : "Lịch sử số đo"} hint={rows.size + " lần đo trong khoảng này"}
        trailing={<Arrow size={20} color={c.secondary} />} onPress={() => setOpen(!open)} />
      {open && [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)).map(row => (
        <ListRow key={row.date} divider title={dayLabel(row.date)}
          hint={row.fields.join(", ").replace(/^./, first => first.toUpperCase())} />
      ))}
    </Sheet>
  );
}

export function BodyCharts({ body, self, children, onPick }: Slots & { body: Body; self: boolean }) {
  const [selected, setSelected] = useState<keyof Body>();
  const fallback = bodyFields.find(field => body[field.key].current) ?? measures[0];
  const field = bodyFields.find(item => item.key === selected) ?? fallback;
  const { current, delta, series } = body[field.key];
  const others = bodyFields.filter(item => item !== field);
  const filled = others.filter(item => body[item.key].current);
  const missing = others.filter(item => !body[item.key].current).map(item => item.label.toLowerCase());
  function pick(key: keyof Body) {
    setSelected(key);
    onPick?.();
  }
  return (
    <>
      <View style={{ gap: 8 }}>
        {current ? (
          <MetricHead label={field.label} value={headLabel(current.value, field.unit)} unit={field.unit}
            change={bodyChange(field.key, delta, field.unit)}
            hint={delta === null ? "Cần ít nhất 2 lần đo để so sánh." : undefined} />
        ) : <Text style={type.heading} accessibilityRole="header">{field.label}</Text>}
        <TrendChart key={field.key} title={field.label} format={value => withUnit(value, field.unit)}
          readings={series.map(point => ({ dateKey: point.periodStartDateKey, value: point.value }))} />
      </View>
      {children}
      <View style={{ gap: 8 }}>
        {filled.length > 0 && (
          <Sheet>
            {filled.map(({ key, label, unit }, index) => {
              const { current: latest, delta: moved } = body[key];
              return latest && (
                <MetricRow key={key} label={label} divider={index > 0} value={withUnit(latest.value, unit)}
                  change={bodyChange(key, moved, unit)} onPress={() => pick(key)} />
              );
            })}
          </Sheet>
        )}
        <Text style={type.small}>
          {self ? "Lấy từ số đo bạn tự lưu mỗi tuần." : "Lấy từ báo cáo tuần đã gửi cho HLV."}
          {missing.length > 0 && " Chưa có " + missing.join(", ") + "."}
        </Text>
      </View>
      <BodyHistory body={body} />
    </>
  );
}

type Wellness = Progress["wellness"];
type HealthKey = Exclude<keyof Wellness, "daily">;
const units = { sleepHours: "giờ", waterMl: "lít", steps: "bước" };
const isRating = (key: HealthKey): key is Rating => !(key in units);
const wellnessFields = [
  ...goals.map(({ key, title }) => ({ key, label: title })),
  ...ratings.map(({ key, label }) => ({ key, label })),
];
/** Nước lưu bằng ml, đọc bằng lít như ở nhật ký. */
const shown = (key: HealthKey, value: number) => key === "waterMl" ? value / 1000 : value;

function healthValue(key: HealthKey, value: number) {
  if (!isRating(key)) return withUnit(value, units[key]);
  return ratings.find(option => option.key === key)?.choices[optionIndex(value)] ?? "Chưa chọn";
}
function summary(wellness: Wellness, key: HealthKey) {
  const data = wellness[key];
  const value = "average" in data ? data.average
    : data.latest ?? wellness.daily.findLast(item => item[key] !== null)?.[key] ?? null;
  return value === null ? null : shown(key, value);
}

export function WellnessCharts({ wellness, children, onPick }: Slots & { wellness: Wellness }) {
  const [selected, setSelected] = useState<HealthKey>();
  const field = wellnessFields.find(item => item.key === selected)
    ?? wellnessFields.find(item => summary(wellness, item.key) !== null)
    ?? { key: "sleepHours" as const, label: "Giấc ngủ" };
  const { key } = field;
  const metric = wellness[key];
  const snapshot = summary(wellness, key);
  const format = (value: number) => healthValue(key, value);
  const levels = isRating(key) ? [0, 1, 2].map(index => optionValue(key, index)) : undefined;
  const points = wellness.daily.flatMap(entry => {
    const value = entry[key];
    if (value === null) return [];
    return [{ dateKey: entry.dateKey, value: isRating(key) ? optionValue(key, optionIndex(value)) : shown(key, value) }];
  });
  const average = points.length > 1 && !levels
    ? points.reduce((sum, item) => sum + item.value, 0) / points.length : null;
  const latest = "latestDateKey" in metric && metric.latestDateKey;
  function pick(next: HealthKey) {
    setSelected(next);
    onPick?.();
  }
  return (
    <>
      <View style={{ gap: 8 }}>
        {snapshot === null ? <Text style={type.heading} accessibilityRole="header">{field.label}</Text> : (
          <MetricHead label={field.label} value={isRating(key) ? format(snapshot) : amountLabel(snapshot, units[key])}
            unit={isRating(key) ? undefined : units[key]}
            hint={"average" in metric ? `Trung bình ${metric.count} ngày ghi nhận${average === null ? "" : ", là đường nét đứt"}.`
              : latest ? "Gần nhất ngày " + dayLabel(latest) + "." : "Lần ghi gần nhất."} />
        )}
        <TrendChart key={key} title={field.label} format={format} readings={points} levels={levels} reference={average} />
      </View>
      {children}
      <Sheet>
        {wellnessFields.filter(item => item.key !== key).map((item, index) => {
          const value = summary(wellness, item.key);
          return (
            <MetricRow key={item.key} label={item.label} divider={index > 0} words={value === null || isRating(item.key)}
              value={value === null ? "Chưa có" : healthValue(item.key, value)} onPress={() => pick(item.key)} />
          );
        })}
      </Sheet>
    </>
  );
}
