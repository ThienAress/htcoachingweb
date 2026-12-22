import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { color, space, type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { chartModel, dayLabel, numberLabel, type Reading } from "./chart";

type Props = {
  title: string;
  readings: Reading[];
  format: (value: number) => string;
  reference?: number | null;
  levels?: number[];
};

export function TrendChart({ title, readings, format, reference, levels }: Props) {
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(Math.max(120, screen.width - 180));
  const [selection, setSelection] = useState<number>();
  const chart = chartModel(readings, width, levels);
  const first = chart?.points[0];
  const last = chart?.points.at(-1);
  const name = title.toLowerCase();
  if (!chart || !first || !last) {
    return <Text style={type.body}>Chưa có dữ liệu {name} trong khoảng đang chọn.</Text>;
  }
  const { points, path, y } = chart;
  const index = Math.min(selection ?? points.length - 1, points.length - 1);
  const active = points[index] ?? last;
  const trend = points.length === 1 ? "một lần ghi nhận" : last.value > first.value ? "tăng"
    : last.value < first.value ? "giảm" : "ổn định";
  const summary = `Biểu đồ ${name}, ${trend}, gần nhất ${format(last.value)} ngày ${dayLabel(last.dateKey)}`;
  function selectAt(x: number) {
    let distance = Infinity;
    let nearest = 0;
    points.forEach((point, i) => {
      if (Math.abs(point.x - x) < distance) {
        distance = Math.abs(point.x - x);
        nearest = i;
      }
    });
    setSelection(nearest);
  }
  return (
    <View style={layout.stack}>
      <View style={styles.chart}>
        <View style={[styles.axis, levels && styles.qualitative]}>
          {chart.ticks.map(tick => (
            <Text key={tick} style={[type.caption, styles.tick, { top: y(tick) - 10 }]} numberOfLines={2}>
              {levels ? format(tick) : numberLabel(tick)}
            </Text>
          ))}
        </View>
        <View style={layout.fill}>
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={summary}
            accessibilityHint="Chạm để chọn điểm hoặc dùng nút chuyển điểm bên dưới."
            onPress={event => selectAt(event.nativeEvent.locationX)}
            onLayout={event => setWidth(Math.max(16, event.nativeEvent.layout.width))}>
            <Svg width="100%" height={160} viewBox={`0 0 ${width} 160`} preserveAspectRatio="none">
              {chart.ticks.map(value => (
                <Line key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke={color.border} />
              ))}
              {reference != null && (
                <Line x1={0} x2={width} y1={y(reference)} y2={y(reference)}
                  stroke={color.success} strokeWidth={1.5} strokeDasharray="5 4" />
              )}
              <Path d={path} fill="none" stroke={color.primary} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} />
              {points.map((point, i) => (
                <Circle key={i} cx={point.x} cy={point.y} r={points.length > 30 ? 1.8 : 3.5} fill={color.primary} />
              ))}
              <Line x1={active.x} x2={active.x} y1={active.y} y2={152} stroke={color.secondary} strokeDasharray="3 4" />
              <Circle cx={active.x} cy={active.y} r={6} fill={color.surface} stroke={color.primary} strokeWidth={3} />
            </Svg>
          </Pressable>
          <View style={layout.row}>
            <Text style={type.caption}>{dayLabel(chart.firstDate).slice(0, 5)}</Text>
            {chart.lastDate !== chart.firstDate && <Text style={type.caption}>{dayLabel(chart.lastDate).slice(0, 5)}</Text>}
          </View>
        </View>
      </View>
      <Text style={layout.accent} accessibilityLiveRegion="polite">{dayLabel(active.dateKey)} · {format(active.value)}</Text>
      {points.length > 1 && (
        <View style={layout.row}>
          <Action label="Trước" accessibilityLabel="Điểm trước" disabled={index === 0} onPress={() => setSelection(index - 1)} />
          <Text style={type.small}>{index + 1} / {points.length}</Text>
          <Action label="Sau" accessibilityLabel="Điểm sau" disabled={index === points.length - 1}
            onPress={() => setSelection(index + 1)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: "row", gap: space.sm },
  axis: { width: "30%" },
  qualitative: { width: "36%" },
  tick: { position: "absolute", right: 0, width: "100%", textAlign: "right" },
});
