import { Image } from "expo-image";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { dark, font, light } from "../theme";
import { card, Ink, Scene, stage } from "./Scene";

const lifts = [
  { image: require("../../assets/images/gioi-thieu/squat.webp"), name: "Barbell Back Squat", work: "4 sets, 8 reps, RPE 8" },
  { image: require("../../assets/images/gioi-thieu/deadlift.webp"), name: "Romanian Deadlift", work: "3 sets, 10 reps, RIR 2" },
  { image: require("../../assets/images/gioi-thieu/glute-bridge.webp"), name: "Glute Bridge", work: "2 sets, 15 reps" },
];

function Training({ top }: { top: number }) {
  return (
    <Scene id="introGym" top={top} photo={{
      source: require("../../assets/images/phong-tap.webp"), position: { left: "78%", top: "50%" },
      shade: [[0, 0.82], [0.3, 0.45], [0.7, 0.6], [1, 1]],
    }}>
      {({ short }) => (
        <View style={[card.white, styles.lesson]}>
          <Ink style={[card.number, styles.lessonName]}>Chân và mông</Ink>
          <Ink style={[card.small, { marginBottom: 12 }]}>Hôm nay 18:00, cùng HLV Hoàng Nam</Ink>
          {lifts.slice(0, short ? 2 : 3).map(({ image, name, work }) => (
            <View key={name} style={styles.lift}>
              <Image source={image} style={styles.thumb} accessible={false} />
              <View style={styles.grow}>
                <Ink style={card.name}>{name}</Ink>
                <Ink style={styles.work}>{work}</Ink>
              </View>
            </View>
          ))}
        </View>
      )}
    </Scene>
  );
}

const macros = [
  { name: "Đạm", grams: "38 g", color: light.brand, share: "72%" },
  { name: "Tinh bột", grams: "12 g", color: light.carb, share: "24%" },
  { name: "Chất béo", grams: "25 g", color: light.fat, share: "52%" },
] as const;

function Meal({ top }: { top: number }) {
  return (
    <Scene id="introMeal" top={top} photo={{
      source: require("../../assets/images/gioi-thieu/ca-kho.webp"), position: { left: "50%", top: "40%" },
      shade: [[0, 0.85], [0.3, 0], [0.62, 0], [1, 1]],
    }}>
      {({ short }) => {
        const height = short ? 128 : 208;
        return (
          <>
            <Svg width={270} height={height + 8} viewBox={"-4 -4 270 " + (height + 8)} style={{ alignSelf: "center" }}>
              {[[0, 0, 0], [262, 0, 90], [262, height, 180], [0, height, 270]].map(([x, y, turn]) => (
                <Path key={turn} d="M0 26V8a8 8 0 0 1 8-8h18" transform={"translate(" + x + " " + y + ") rotate(" + turn + ")"}
                  fill="none" stroke={light.white} strokeWidth={4} strokeLinecap="round" />
              ))}
            </Svg>
            <View style={[card.white, styles.meal, { marginTop: short ? 14 : 28 }]}>
              <View style={styles.between}>
                <Ink style={styles.dish}>Cá kho</Ink>
                <Ink style={{ fontSize: 15, lineHeight: 36 }}><Ink style={[card.number, styles.kcal]}>425</Ink> kcal</Ink>
              </View>
              <View style={styles.macros}>
                {macros.map(({ name, grams, color, share }) => (
                  <View key={name} style={styles.grow}>
                    <View style={[styles.between, { gap: 2 }]}>
                      <Ink style={styles.macro}>{name}</Ink>
                      <Ink style={[styles.macro, styles.grams]}>{grams}</Ink>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: share, backgroundColor: color }]} /></View>
                  </View>
                ))}
              </View>
            </View>
          </>
        );
      }}
    </Scene>
  );
}

// Mốc cân nặng theo khung 390 của bản thiết kế; hai mốc đầu nằm ngoài mép trái để máy tính bảng vẫn liền nét.
const weights: [x: number, y: number][] = [[-420, 2], [-180, 12], [0, 14], [46, 24], [92, 42], [138, 38], [184, 62], [230, 74], [276, 88], [322, 100], [352, 116]];

function Coach({ top }: { top: number }) {
  return (
    <Scene id="introCoach" top={top}>
      {({ short, edge }) => {
        const tall = short ? 0.5 : 1;
        const line = "M" + weights.map(([x, y]) => x + " " + y * tall).join("L");
        const start = 24 - edge;
        return (
          <>
            <Ink style={styles.chartName}>Cân nặng 30 ngày qua</Ink>
            <View style={[styles.between, { height: short ? 56 : 80 }]}>
              <Ink style={{ fontSize: 18, lineHeight: short ? 56 : 80, color: light.white }}>
                <Ink style={[card.number, { color: light.white }, short ? styles.weightShort : styles.weight]}>64,0</Ink> kg
              </Ink>
              <View style={styles.badge}><Ink style={styles.badgeText}>Giảm 2,4 kg</Ink></View>
            </View>
            <Svg width={edge + stage + 24} height={150 * tall} viewBox={[start, 0, edge + stage + 24, 150 * tall].join(" ")}
              style={{ marginLeft: -edge, marginTop: 2 }}>
              <Defs>
                <LinearGradient id="introWeight" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset={0} stopColor={light.brand} stopOpacity={0.34} />
                  <Stop offset={1} stopColor={light.brand} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={line + "V" + 150 * tall + "H-420Z"} fill="url(#introWeight)" />
              <Path d={line} fill="none" stroke={light.brand} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
              <Circle cx={352} cy={116 * tall} r={9} fill={light.brand} stroke={light.ink} strokeWidth={4} />
            </Svg>
            <View style={[styles.note, { marginTop: short ? 6 : 14 }]}>
              <View style={styles.avatar}><Ink style={styles.initials}>HN</Ink></View>
              <View style={styles.bubble}>
                <Ink style={styles.coachName}>HLV Hoàng Nam</Ink>
                <Ink>Tuần này rất tốt. Tối bớt nửa chén cơm nhé.</Ink>
              </View>
            </View>
          </>
        );
      }}
    </Scene>
  );
}

const dishes = [["Gà xào hạt điều", "480 kcal, 38 g đạm"], ["Cá kho và cơm", "530 kcal, 40 g đạm"]];

function Assistant({ top }: { top: number }) {
  return (
    <Scene id="introChat" top={top}>
      {({ short }) => (
        <>
          <View style={styles.question}><Ink style={{ color: light.white }}>Tối nay ăn gì cho đủ đạm?</Ink></View>
          <Ink style={styles.answer}>Bạn còn thiếu 32 g đạm</Ink>
          {dishes.map(([name, facts]) => (
            <View key={name} style={styles.dishRow}>
              <View style={styles.dot} />
              <Ink style={[card.onDark, styles.grow]}><Ink style={[card.onDark, { fontFamily: font.bold }]}>{name}</Ink>: {facts}</Ink>
            </View>
          ))}
          {!short && <Ink style={[card.onDark, { marginTop: 10 }]}>Cả hai món đều vừa mức kcal còn lại của hôm nay.</Ink>}
          <View style={[styles.ask, { marginTop: short ? 24 : 58 }]}>
            <Ink style={[styles.grow, { color: light.onInk }]}>Hỏi về ăn uống, tập luyện</Ink>
            <View style={styles.send}><ArrowUp size={22} strokeWidth={2.4} color={light.ink} /></View>
          </View>
        </>
      )}
    </Scene>
  );
}

export type Slide = { title: string; text: string; Art: (props: { top: number }) => ReactNode };

export const slides: Slide[] = [
  { title: "Mở app là biết\nhôm nay tập gì", Art: Training,
    text: "HLV soạn sẵn giáo án. Bạn xem từng bài và đặt lịch tập ngay trong app." },
  { title: "Chụp món ăn,\nra ngay số kcal", Art: Meal,
    text: "App ước tính kcal và đạm từ ảnh. Bạn sửa lại nếu cần rồi lưu." },
  { title: "HLV theo sát\nbạn từng tuần", Art: Coach,
    text: "Số đo, nhật ký, bữa ăn đều tới HLV. Nhận xét hiện ngay trong app." },
  { title: "Thắc mắc gì,\nhỏi HT Assistant", Art: Assistant,
    text: "Hỏi chuyện ăn uống, tập luyện bất cứ lúc nào. Khi đau hoặc có bệnh, hãy gặp bác sĩ." },
];

const styles = StyleSheet.create({
  grow: { flex: 1 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  lesson: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 9 },
  lessonName: { fontSize: 26, lineHeight: 36 },
  lift: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 9, borderTopWidth: 1, borderTopColor: light.border },
  thumb: { width: 62, height: 62, borderRadius: 12, borderWidth: 1, borderColor: light.border },
  work: { fontFamily: font.semibold, fontSize: 14, lineHeight: 21, color: light.primary },
  meal: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18 },
  dish: { fontFamily: font.bold, fontSize: 17, lineHeight: 24 },
  kcal: { fontSize: 28, lineHeight: 36 },
  macros: { flexDirection: "row", gap: 16, marginTop: 8 },
  macro: { fontSize: 13, lineHeight: 19, color: light.secondary },
  grams: { fontFamily: font.bold, color: light.text },
  track: { height: 6, borderRadius: 3, marginTop: 4, backgroundColor: light.muted, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  chartName: { fontSize: 15, lineHeight: 22, color: light.onInk },
  weight: { fontSize: 64, lineHeight: 80 },
  weightShort: { fontSize: 42, lineHeight: 56 },
  badge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: dark.successBg },
  badgeText: { fontFamily: font.semibold, fontSize: 15, lineHeight: 22, color: dark.success },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: light.white },
  initials: { fontFamily: font.bold, fontSize: 15, lineHeight: 22, color: light.ink },
  bubble: { flex: 1, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, borderTopLeftRadius: 6, backgroundColor: light.white },
  coachName: { fontFamily: font.bold, fontSize: 15, lineHeight: 22 },
  question: {
    alignSelf: "flex-end", maxWidth: 286, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, borderBottomRightRadius: 6,
    backgroundColor: light.ink3,
  },
  answer: { fontFamily: font.bold, fontSize: 20, lineHeight: 28, marginTop: 22, color: dark.text },
  dishRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 9, backgroundColor: light.brand },
  ask: {
    flexDirection: "row", alignItems: "center", height: 60, paddingLeft: 20, paddingRight: 8, borderRadius: 30, borderWidth: 1,
    borderColor: dark.border, backgroundColor: dark.surface,
  },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: dark.primary },
});
