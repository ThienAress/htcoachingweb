import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { useTheme } from "../theme";

// Toạ độ theo khung 390 x 84, bên phải đối xứng với bên trái.
const frame = { width: 390, height: 84 };
const plates = [{ x: 102, w: 17, h: 74 }, { x: 82, w: 16, h: 62 }, { x: 63, w: 15, h: 49 }, { x: 45, w: 14, h: 36 }];

type PlateProps = (typeof plates)[number] & { on: boolean; side: 1 | -1; scale: number; still: boolean };

function Plate({ x, w, h, on, side, scale: k, still }: PlateProps) {
  const c = useTheme();
  const [place] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    if (still) {
      place.setValue(on ? 1 : 0);
      return;
    }
    const move = Animated.timing(place, {
      toValue: on ? 1 : 0, duration: 500, delay: 120, easing: Easing.bezier(0.2, 1.15, 0.35, 1), useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [on, place, still]);
  const left = (side === 1 ? x : frame.width - x - w) * k;
  const box = { left, top: (frame.height - h) / 2 * k, width: w * k, height: h * k, borderRadius: 5 * k };
  return (
    <>
      <View style={[styles.part, box, { backgroundColor: c.ink, borderColor: c.ghost, borderWidth: 2 * k }]} />
      <Animated.View style={[styles.part, box, styles.plate, {
        backgroundColor: c.brand,
        opacity: place.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: "clamp" }),
        transform: [{ translateX: place.interpolate({ inputRange: [0, 1], outputRange: [-60 * side * k, 0] }) }],
      }]}>
        <View style={{ width: 3 * k, height: (h - 18) * k, borderRadius: 1.5 * k, backgroundColor: c.ink, opacity: 0.28 }} />
      </Animated.View>
    </>
  );
}

/** Thanh tạ báo đang ở màn nào: mỗi màn lắp thêm một cặp đĩa. */
export function IntroBarbell({ page, total, still }: { page: number; total: number; still: boolean }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const k = Math.min(width, frame.width) / frame.width;
  const bar = (x: number, y: number, w: number, h: number, r: number, backgroundColor: string) => (
    <View key={x} style={[styles.part, { left: x * k, top: y * k, width: w * k, height: h * k, borderRadius: r * k, backgroundColor }]} />
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={"Màn " + (page + 1) + " trên " + total}
      style={{ alignSelf: "center", width: frame.width * k, height: frame.height * k }}>
      {[bar(22, 36, 99, 12, 4, c.steel), bar(269, 36, 99, 12, 4, c.steel), bar(119, 38.5, 152, 7, 3, c.silver),
        bar(122, 28, 8, 28, 3, c.silver), bar(260, 28, 8, 28, 3, c.silver)]}
      {plates.slice(0, total).map((plate, i) => ([1, -1] as const).map(side => (
        <Plate key={i + "-" + side} {...plate} on={i <= page} side={side} scale={k} still={still} />
      )))}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { position: "absolute" },
  plate: { alignItems: "center", justifyContent: "center" },
});
