import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { size, type, useTheme } from "../theme";
import { layout } from "../ui/QueryContent";
import { IconButton } from "../ui/Surfaces";
import { chartModel, dayLabel, numberLabel, type Reading } from "./chart";
import { Text } from "../ui/Text";

type Props = {
  title: string;
  readings: Reading[];
  format: (value: number) => string;
  reference?: number | null;
  levels?: number[];
};

export function TrendChart({ title, readings, format, reference, levels }: Props) {
  const c = useTheme();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(Math.max(120, Math.min(screen.width, size.content) - 88));
  const [selection, setSelection] = useState<number>();
  const chart = chartModel(readings, width, levels);
  const first = chart?.points[0];
  const last = chart?.points.at(-1);
  const name = title.toLowerCase();
  if (!chart || !first || !last) {
    return <Text style={type.body}>Chưa có dữ liệu {name} trong khoảng đang chọn.</Text>;
  }
  const { points, path, area, lonely, y } = chart;
  const index = Math.min(selection ?? points.length - 1, points.length - 1);
  const active = points[index] ?? last;
  const trend = points.length === 1 ? "một lần ghi nhận" : last.value > first.value ? "tăng"
    : last.value < first.value ? "giảm" : "ổn định";
  const summary = `Biểu đồ ${name}, ${trend}, gần nhất ${format(last.value)} ngày ${dayLabel(last.dateKey)}`;
  const label = (value: number) => levels ? format(value) : numberLabel(value);
  const longest = Math.max(...chart.ticks.map(value => label(value).length));
  const axis = levels ? "26%" as const : Math.max(28, longest * 8) * Math.max(1, screen.fontScale);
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
    <View style={{ gap: 8 }}>
      <View style={styles.chart}>
        <View style={layout.fill}>
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={summary}
            accessibilityHint="Chạm để chọn điểm hoặc dùng nút chuyển điểm bên dưới."
            onPress={event => selectAt(event.nativeEvent.locationX)}
            onLayout={event => setWidth(Math.max(16, event.nativeEvent.layout.width))}>
            <Svg width="100%" height={160} viewBox={`0 0 ${width} 160`} preserveAspectRatio="none">
              {chart.ticks.map(value => (
                <Line key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke={c.border} />
              ))}
              <Path d={area} fill={c.brand} fillOpacity={0.1} />
              {reference != null && (
                <Line x1={0} x2={width} y1={y(reference)} y2={y(reference)}
                  stroke={c.secondary} strokeWidth={1.5} strokeDasharray="5 4" />
              )}
              <Path d={path} fill="none" stroke={c.brand} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
              {lonely.map(point => <Circle key={point.dateKey} cx={point.x} cy={point.y} r={3.5} fill={c.brand} />)}
              <Circle cx={active.x} cy={active.y} r={7} fill={c.brand} stroke={c.surface} strokeWidth={3} />
            </Svg>
          </Pressable>
          <View style={styles.dates}>
            <Text style={type.small}>{dayLabel(chart.firstDate).slice(0, 5)}</Text>
            {chart.lastDate !== chart.firstDate && <Text style={type.small}>{dayLabel(chart.lastDate).slice(0, 5)}</Text>}
          </View>
        </View>
        <View style={{ width: axis }}>
          {chart.ticks.map(tick => (
            <Text key={tick} style={[type.small, styles.tick, { top: y(tick) - 10 }]} numberOfLines={2}>{label(tick)}</Text>
          ))}
        </View>
      </View>
      {points.length > 1 && (
        <View style={styles.points}>
          <IconButton label="Điểm trước" disabled={index === 0} onPress={() => setSelection(index - 1)}>
            <ChevronLeft size={22} color={c.text} />
          </IconButton>
          <Text style={[type.label, styles.point]} accessibilityLiveRegion="polite">
            {dayLabel(active.dateKey)}: {format(active.value)}
          </Text>
          <IconButton label="Điểm sau" disabled={index === points.length - 1} onPress={() => setSelection(index + 1)}>
            <ChevronRight size={22} color={c.text} />
          </IconButton>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: "row", gap: 4 },
  tick: { position: "absolute", right: 0, width: "100%", textAlign: "right" },
  dates: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 8, paddingTop: 4 },
  points: { flexDirection: "row", alignItems: "center", gap: 8 },
  point: { flex: 1, textAlign: "center" },
});
