import type { Progress } from "@htcoaching/contracts";
import { useState } from "react";
import { Text, View } from "react-native";
import { measures } from "../journal/weekly";
import { goals, optionIndex, optionValue, ratings, type Rating } from "../journal/wellness";
import { Choice } from "../meals/fields";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { dayLabel, deltaLabel, withUnit } from "./chart";
import { TrendChart } from "./TrendChart";

type Body = Progress["bodyProgress"];
const bodyFields = [
  ...measures.slice(0, 4), { key: "waistHipRatio", label: "Tỷ lệ eo/hông", unit: "" } as const,
  ...measures.slice(4),
];

function BodyHistory({ body }: { body: Body }) {
  const [open, setOpen] = useState(false);
  const rows = new Map<string, { date: string; fields: string[] }>();
  for (const { key, label, unit } of bodyFields) {
    for (const point of body[key].series) {
      const row = rows.get(point.dateKey) ?? { date: point.periodStartDateKey, fields: [] as string[] };
      row.fields.push(label + " " + withUnit(point.value, unit));
      rows.set(point.dateKey, row);
    }
  }
  if (!rows.size) return null;
  return (
    <View style={layout.stack}>
      <Action label={open ? "Ẩn lịch sử số đo" : "Lịch sử số đo"} onPress={() => setOpen(!open)} />
      {open && [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)).map(row => (
        <View key={row.date}>
          <Text style={type.label}>{dayLabel(row.date)}</Text>
          <Text style={type.small}>{row.fields.join(" · ")}</Text>
        </View>
      ))}
    </View>
  );
}

export function BodyCharts({ body, self }: { body: Body; self: boolean }) {
  const [selected, setSelected] = useState<keyof Body>();
  const fallback = bodyFields.find(field => body[field.key].current) ?? measures[0];
  const field = bodyFields.find(item => item.key === selected) ?? fallback;
  const metric = body[field.key];
  const first = metric.series[0];
  const format = (value: number) => withUnit(value, field.unit);
  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Chỉ số cơ thể</Text>
        <Text style={type.small}>{self ? "Từ số đo bạn tự lưu mỗi tuần." : "Từ báo cáo tuần đã gửi cho HLV."}</Text>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Chỉ số cơ thể">
          {bodyFields.map(item => {
            const { current, delta } = body[item.key];
            const amount = current ? withUnit(current.value, item.unit) : "Chưa có";
            const change = delta === null ? "" : "\n" + deltaLabel(delta, item.unit);
            return (
              <Choice key={item.key} label={item.label + "\n" + amount + change} accessibilityLabel={item.label}
                selected={field.key === item.key} pair onPress={() => setSelected(item.key)} />
            );
          })}
        </View>
      </View>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">{field.label}</Text>
        {first && metric.current && (
          <>
            <Text style={type.body}>Từ {format(first.value)} đến {format(metric.current.value)}</Text>
            <Text style={layout.accent}>{metric.delta === null
              ? "Cần ít nhất 2 lần đo để so sánh."
              : "Thay đổi " + deltaLabel(metric.delta, field.unit)}</Text>
            <Text style={type.small}>Đường nét đứt đánh dấu số đo đầu kỳ.</Text>
          </>
        )}
        <TrendChart key={field.key} title={field.label} reference={first?.value} format={format}
          readings={metric.series.map(point => ({ dateKey: point.periodStartDateKey, value: point.value }))} />
      </View>
      <BodyHistory body={body} />
    </>
  );
}

type Wellness = Progress["wellness"];
type HealthKey = Exclude<keyof Wellness, "daily">;
const units = { sleepHours: "giờ", waterMl: "ml", steps: "bước" };
const isRating = (key: HealthKey): key is Rating => !(key in units);
const wellnessFields = [
  ...goals.map(({ key, title }) => ({ key, label: title })),
  ...ratings.map(({ key, label }) => ({ key, label })),
];

function healthValue(key: HealthKey, value: number) {
  if (!isRating(key)) return withUnit(value, units[key]);
  return ratings.find(option => option.key === key)?.choices[optionIndex(value)] ?? "Chưa chọn";
}
function summary(wellness: Wellness, key: HealthKey) {
  const data = wellness[key];
  if ("average" in data) return data.average;
  return data.latest ?? wellness.daily.findLast(item => item[key] !== null)?.[key] ?? null;
}

export function WellnessCharts({ wellness }: { wellness: Wellness }) {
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
    return [{ dateKey: entry.dateKey, value: isRating(key) ? optionValue(key, optionIndex(value)) : value }];
  });
  const average = points.length && !levels
    ? points.reduce((sum, item) => sum + item.value, 0) / points.length : null;
  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Chỉ số sức khỏe</Text>
        <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Chỉ số sức khỏe">
          {wellnessFields.map(item => {
            const value = summary(wellness, item.key);
            const amount = value === null ? "Chưa có" : healthValue(item.key, value);
            return (
              <Choice key={item.key} label={item.label + "\n" + amount} accessibilityLabel={item.label}
                pair selected={item.key === key} onPress={() => setSelected(item.key)} />
            );
          })}
        </View>
      </View>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">{field.label}</Text>
        {snapshot !== null && (
          <Text style={type.body}>{"average" in metric
            ? `Trung bình ${format(snapshot)} từ ${metric.count} ngày ghi nhận.`
            : "Gần nhất · " + format(snapshot) + (metric.latestDateKey ? " · " + dayLabel(metric.latestDateKey) : "")}</Text>
        )}
        {average !== null && <Text style={type.small}>Đường nét đứt là giá trị trung bình trong kỳ.</Text>}
        <TrendChart key={key} title={field.label} format={format} readings={points} levels={levels} reference={average} />
      </View>
    </>
  );
}
