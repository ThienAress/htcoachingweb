import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme";

export function SessionArt() {
  const c = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 358 148" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="floor" x1="0" x2="0.7" y1="0" y2="1">
            <Stop stopColor={c.steel} /><Stop offset={1} stopColor={c.ink} />
          </LinearGradient>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop stopColor={c.ink} stopOpacity={0.18} /><Stop offset={1} stopColor={c.ink} stopOpacity={0.9} />
          </LinearGradient>
          <RadialGradient id="iron" cx="30%" cy="12%" r="74%">
            <Stop stopColor={c.steel} /><Stop offset={0.65} stopColor={c.ink3} /><Stop offset={1} stopColor={c.ink} />
          </RadialGradient>
        </Defs>
        <Rect width={358} height={148} fill="url(#floor)" />
        <Path d="M147 0L0 84 M358 25L185 148 M142 0L350 148" stroke={c.ink} strokeWidth={2} opacity={0.5} />
        <G transform="translate(40 -1) scale(1 0.6)">
          <Circle cy={14} r={75} fill={c.ink} />
          <Circle r={75} fill="url(#iron)" stroke={c.steel} />
          <Circle r={60} strokeWidth={6} stroke={c.ink2} fill="none" />
          <Circle r={22} strokeWidth={6} stroke={c.steel} fill={c.ink} />
        </G>
        <G transform="translate(230 66) rotate(-39)">
          <Rect x={-215} y={-9} height={18} width={230} fill={c.silver} />
          <Rect x={-215} y={-2} height={11} width={230} fill={c.steel} />
          {[-34, -22, -10, 2].map(x => (
            <G key={x} transform={"translate(" + x + " 0) scale(0.52 1)"}>
              <Circle r={76} fill="url(#iron)" stroke={c.steel} />
              <Circle r={66} fill={c.ink} />
              <Circle r={58} fill="url(#iron)" />
              <Circle r={28} fill={c.ink} stroke={c.steel} strokeWidth={3} />
            </G>
          ))}
          <Rect width={65} y={-10} height={20} fill="url(#iron)" />
          <Circle cx={65} r={10} fill={c.ink2} stroke={c.steel} />
        </G>
        <Rect width={358} height={148} fill="url(#fade)" />
      </Svg>
    </View>
  );
}
