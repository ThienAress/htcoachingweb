import type { Today } from "@htcoaching/contracts";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { font, type, useTheme } from "../theme";
import { Text } from "../ui/Text";

const plates = [
  { x: 101, y: 10, w: 20 }, { x: 81, y: 26, w: 17 }, { x: 65, y: 42, w: 13 },
];

export function tasks(day: Today) {
  const { training, nutrition, journal } = day.summary.moduleProgress;
  const jobs = day.accessMode === "self_managed" ? [nutrition, journal] : [training, nutrition, journal];
  return {
    total: jobs.length, done: jobs.filter(job => job.percent === 100).length,
    empty: jobs.every(job => job.percent === null),
  };
}

export function Barbell({ done, total, caption }: { done: number; total: number; caption?: string }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const display = Math.min(width, 390);
  return (
    <View style={[styles.art, { width: display, maxWidth: "100%" }]} accessible={!!caption} accessibilityRole="image"
      accessibilityLabel={caption ? "Đã xong " + done + " trên " + total + " " + caption : undefined}>
      <Svg width="100%" height="100%" viewBox="0 0 390 156" accessible={false}>
        {[22, 269].map(x => <Rect key={x} x={x} y={71} width={99} height={14} rx={4} fill={c.steel} />)}
        <Rect x={119} y={74} width={152} height={8} rx={3} fill={c.silver} />
        {[122, 259].map(x => <Rect key={x} x={x} y={63} width={9} height={30} rx={3} fill={c.silver} />)}
        {plates.slice(0, total).map(({ x, y, w }, i) => [x, 390 - x - w].map(left => (
          i < done ? [
            <Rect key={left} x={left} y={y} width={w} height={156 - 2 * y} rx={5} fill={c.brand} />,
            <Rect key={left + 1} x={left + (w - 3) / 2} y={y + 10} width={3} height={136 - 2 * y} rx={1.5}
              fill={c.ink} fillOpacity={0.28} />,
          ] : <Rect key={left} x={left + 1} y={y + 1} width={w - 2} height={154 - 2 * y} rx={5}
            fill={c.ink} stroke={c.ghost} strokeWidth={2} />
        )))}
      </Svg>
      {caption && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.counter]}>
          <Text allowFontScaling={false} style={[styles.number, { color: c.white, fontSize: display * 40 / 390,
            lineHeight: display * 48 / 390 }]}>{done}/{total}</Text>
          <Text allowFontScaling={false} style={[styles.caption, { color: c.silver }]}>{caption}</Text>
        </View>
      )}
    </View>
  );
}

export function TaskDisc({ done }: { done: boolean }) {
  const c = useTheme();
  return (
    <Svg width={40} height={40} viewBox="0 0 40 40" accessible={false}>
      {done ? (
        <>
          <Circle cx={20} cy={20} r={19} fill={c.brand} />
          <Circle cx={20} cy={20} r={13} fill="none" stroke={c.ink} strokeOpacity={0.3} strokeWidth={2} />
          <Path d="M13.5 20.5l4.5 4.5 9-10" fill="none" stroke={c.ink} strokeWidth={3}
            strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : [18, 5].map(r => <Circle key={r} cx={20} cy={20} r={r} fill="none" stroke={c.strongBorder} strokeWidth={2} />)}
    </Svg>
  );
}

const styles = StyleSheet.create({
  art: { alignSelf: "center", aspectRatio: 390 / 156, marginTop: 10 },
  counter: { alignItems: "center" },
  number: { position: "absolute", top: "12.82%", fontFamily: font.display },
  caption: { ...type.small, position: "absolute", top: "57.7%" },
});
