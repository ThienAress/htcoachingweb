import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { useReducedMotion } from "../ui/useAccessibility";

const cycle = 3400;
const samples = Array.from({ length: 69 }, (_, index) => index / 68);
const ease = (value: number) => {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
};

/** Vị trí một chấm trong vòng lặp: lượn sóng, chụm thành tam giác, xoay một vòng rồi tách ra. */
function place(dot: number, start: number, time: number) {
  const gather = ease((time - 0.44) / 0.12) - ease((time - 0.86) / 0.12);
  const turn = ease((time - 0.5) / 0.4) * 2 * Math.PI;
  const beat = time / 0.44 * 2 - dot * 0.22;
  const wave = beat > 0 && beat < 1.56 ? -7 * Math.sin(Math.PI * (beat % 0.78) / 0.78) : 0;
  const angle = start * Math.PI / 180 + turn;
  return {
    x: (dot - 1) * 13 * (1 - gather) + 9 * Math.cos(angle) * gather,
    y: wave * (1 - gather) + 9 * Math.sin(angle) * gather,
  };
}

const tracks = [150, 270, 390].map((start, dot) => {
  const path = samples.map(time => place(dot, start, time));
  return {
    x: { inputRange: samples, outputRange: path.map(point => point.x) },
    y: { inputRange: samples, outputRange: path.map(point => point.y) },
  };
});

export function ThinkingDots({ searching }: { searching: boolean }) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [time] = useState(() => new Animated.Value(0));
  useEffect(() => {
    time.setValue(0);
    if (reduced) return;
    const motion = Animated.loop(Animated.timing(time, {
      toValue: 1, duration: cycle, easing: Easing.linear, useNativeDriver: Platform.OS !== "web",
    }));
    motion.start();
    return () => motion.stop();
  }, [reduced, time]);
  const tones = [c.brand, c.text, c.steel];
  return (
    <View accessible accessibilityRole="text" accessibilityLiveRegion="polite"
      accessibilityLabel={searching ? "Đang tra cứu…" : "Đang trả lời…"} style={styles.row}>
      <View style={styles.stage}>
        {tracks.map((track, index) => (
          <Animated.View key={index} style={[styles.dot, { backgroundColor: tones[index], transform: [
            { translateX: time.interpolate(track.x) }, { translateY: time.interpolate(track.y) },
          ] }]} />
        ))}
      </View>
      {searching && <Text style={type.small}>Đang tra cứu…</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  stage: { width: 40, height: 32, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", width: 9, height: 9, borderRadius: 5 },
});
