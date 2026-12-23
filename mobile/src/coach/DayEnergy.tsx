import type { MealTotals } from "@htcoaching/contracts";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { font, type, useTheme } from "../theme";
import { amount } from "../ui/Nutrition";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

/** Tổng năng lượng khách đã ăn trong ngày, kèm vòng phần trăm khi có thực đơn được giao. */
export function DayEnergy({ value, target }: { value: MealTotals; target: MealTotals | null }) {
  const c = useTheme();
  const goal = target && target.calories > 0 ? target.calories : undefined;
  const percent = goal && Math.round(value.calories / goal * 100);
  const over = !!percent && percent > 100;
  const length = Math.PI * 78;
  return (
    <Sheet style={styles.card}>
      {percent !== undefined && (
        <View style={styles.ring} accessible accessibilityRole="image" accessibilityLabel={"Đã ăn " + percent + "% mục tiêu"}>
          <Svg width={88} height={88} viewBox="0 0 88 88" style={StyleSheet.absoluteFill}>
            <Circle cx={44} cy={44} r={39} stroke={c.muted} strokeWidth={10} fill="none" />
            {percent > 0 && <Circle cx={44} cy={44} r={39} stroke={over ? c.danger : c.brand} strokeWidth={10} fill="none"
              strokeLinecap="round" strokeDasharray={[length, length]} strokeDashoffset={length * (1 - Math.min(100, percent) / 100)}
              rotation={-90} origin="44,44" />}
          </Svg>
          <Text allowFontScaling={false} style={[styles.percent, { color: over ? c.danger : c.text }]}>{percent}%</Text>
        </View>
      )}
      <View style={styles.text}>
        <Text style={[type.label, { fontSize: 17, lineHeight: 24, color: c.text }]}>
          {amount(value.calories)}{goal ? " / " + amount(goal) : ""} kcal
        </Text>
        <Text style={[type.body, { color: c.secondary }]}>
          Đạm {amount(value.protein)} g, tinh bột {amount(value.carb)} g, béo {amount(value.fat)} g
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderRadius: 22 },
  ring: { width: 88, height: 88, alignItems: "center", justifyContent: "center" },
  percent: { fontFamily: font.display, fontSize: 22, lineHeight: 30 },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
