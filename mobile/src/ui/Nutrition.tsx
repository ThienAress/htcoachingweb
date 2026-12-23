import type { MealTotals } from "@htcoaching/contracts";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { dark, font, size, type, useTheme } from "../theme";
import { Sheet } from "./Surfaces";
import { Text } from "./Text";

const formatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
export const amount = (value: number) => formatter.format(value);

const macros = [
  ["protein", "Đạm", "brand", 4], ["carb", "Tinh bột", "carb", 4], ["fat", "Chất béo", "fat", 9],
] as const;

type Nutrients = Pick<MealTotals, "protein" | "carb" | "fat">;

export function MacroBar({ value, ink, height = 12 }: { value: Nutrients; ink?: boolean; height?: number }) {
  const theme = useTheme();
  const c = ink ? dark : theme;
  return (
    <View accessible accessibilityRole="image" style={{ flexDirection: "row", gap: 4, height }}
      accessibilityLabel={macros.map(([key, label]) => label + " " + amount(value[key]) + " g").join(", ")}>
      {macros.map(([key, , color, factor]) => value[key] > 0 && (
        <View key={key} style={{ flex: value[key] * factor, borderRadius: 4, backgroundColor: c[color] }} />
      ))}
    </View>
  );
}

export function MacroLabels({ value, ink }: { value: Nutrients; ink?: boolean }) {
  const c = useTheme();
  return (
    <View style={styles.labels}>
      {macros.map(([key, name]) => (
        <Text key={key} style={[type.small, { fontSize: 14, lineHeight: 22, color: ink ? c.white : c.text }]}>
          {key === "fat" ? "Béo" : name} {amount(value[key])} g
        </Text>
      ))}
    </View>
  );
}

function Ring({ eaten, target }: { eaten: number; target: number }) {
  const c = useTheme();
  const over = eaten > target;
  const kcal = amount(Math.abs(target - eaten));
  const length = Math.PI * 115;
  return (
    <View style={styles.ring} accessible accessibilityRole="image"
      accessibilityLabel={(over ? "Vượt " : "Còn ") + kcal + " kcal"}>
      <Svg width={128} height={128} style={StyleSheet.absoluteFill} viewBox="0 0 128 128">
        <Circle cx={64} cy={64} r={57.5} stroke={c.muted} strokeWidth={13} fill="none" />
        {eaten > 0 && <Circle cx={64} cy={64} r={57.5} stroke={over ? c.danger : c.brand} strokeWidth={13}
          fill="none" strokeLinecap="round" strokeDasharray={[length, length]}
          strokeDashoffset={length * (1 - Math.min(1, eaten / target))} rotation={-90} origin="64,64" />}
      </Svg>
      <Text allowFontScaling={false} adjustsFontSizeToFit numberOfLines={1}
        style={[styles.number, { color: over ? c.danger : c.text }]}>{kcal}</Text>
      <Text allowFontScaling={false} style={type.small}>{over ? "kcal vượt" : "kcal còn lại"}</Text>
    </View>
  );
}

export function NutrientGrid({ value }: { value: MealTotals }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const columns = Math.min(width, size.content) / fontScale;
  const basis = columns < 220 ? "100%" : columns < 350 ? "45%" : "21%";
  const nutrients = [["calories", "kcal", "text"], ...macros] as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {nutrients.map(([key, label, color]) => {
        const unit = key === "calories" ? "" : " g";
        const display = amount(value[key]);
        return (
          <View key={key} accessible accessibilityLabel={key === "calories" ? display + " kcal" : label + " " + display + unit}
            style={{ flexBasis: basis, flexGrow: 1, paddingTop: 8, borderTopWidth: 4, borderColor: c[color] }}>
            <Text style={type.title}>{display}{unit}</Text>
            <Text style={type.small}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function EnergyCard({ label, value, target, large, children }: {
  label: string; value?: MealTotals; target?: number | null; large?: boolean; children?: ReactNode;
}) {
  const c = useTheme();
  return (
    <Sheet ink style={{ borderRadius: large ? 24 : 22, paddingHorizontal: 20, paddingVertical: large ? 20 : 18 }}>
      <View style={styles.labels}>
        <Text style={[type.body, { color: c.silver }]}>{label}</Text>
        {target != null && <Text style={[type.body, { color: c.silver }]}>mục tiêu {amount(target)}</Text>}
      </View>
      {value && (
        <>
          <View style={[styles.energy, { marginBottom: large ? 21 : 8 }]}>
            <Text style={[styles.kcal, { fontSize: large ? 52 : 36, lineHeight: large ? 64 : 46, color: c.white }]}>
              {amount(value.calories)}
            </Text>
            <Text style={[type.title, { fontSize: large ? 22 : 18, color: c.white }]}>kcal</Text>
          </View>
          <MacroBar ink value={value} height={large ? 12 : 10} />
          <View style={{ marginTop: large ? 10 : 8 }}>
            <MacroLabels ink value={value} />
          </View>
        </>
      )}
      {children && <View style={{ marginTop: value ? 12 : 16 }}>{children}</View>}
    </Sheet>
  );
}

export function MealEstimate({ value }: { value: MealTotals }) {
  const c = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const row = width >= 360 && fontScale <= 1.15;
  const energy = macros.reduce((sum, [key, , , factor]) => sum + value[key] * factor, 0);
  return (
    <View style={[{ gap: 20 }, row && { flexDirection: "row", alignItems: "center" }]}>
      <View style={[styles.estimate, { backgroundColor: c.tint }]} accessible
        accessibilityLabel={"Năng lượng, " + amount(value.calories) + " kcal"}>
        <Text style={[styles.number, { fontSize: 28, lineHeight: 34, color: c.text }]}
          allowFontScaling={false} adjustsFontSizeToFit numberOfLines={1}>{amount(value.calories)}</Text>
        <Text style={type.small} allowFontScaling={false}>kcal</Text>
      </View>
      <View style={[{ gap: 12 }, row && { flex: 1 }]}>
        {macros.map(([key, name, color, factor]) => {
          const percent = energy > 0 ? value[key] * factor * 100 / energy : 0;
          return (
            <View key={key} style={{ gap: 4 }}>
              <View style={styles.labels}>
                <Text style={[type.caption, { color: c.text }]}>{name}</Text>
                <Text style={type.small}>{amount(value[key])} g</Text>
              </View>
              <View style={[styles.track, { backgroundColor: c.muted }]} accessible
                accessibilityLabel={name + " chiếm " + amount(percent) + "% năng lượng từ ba chất"}>
                <View style={{ height: 8, borderRadius: 4, width: `${percent}%`, backgroundColor: c[color] }} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function NutritionSummary({ value, target }: { value: MealTotals; target?: MealTotals | null }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const goal = target && target.calories > 0 ? target : undefined;
  const stacked = width < 380 || fontScale > 1.1;
  return (
    <Sheet style={[styles.summary, !stacked && { flexDirection: "row", alignItems: "center" }]}>
      {goal && <Ring eaten={value.calories} target={goal.calories} />}
      <View style={[{ gap: 12 }, !stacked && { flex: 1 }]}>
        <View>
          {goal && <Text style={type.small}>Đã ăn</Text>}
          <Text style={[type.label, { fontSize: 17 }]}>
            {goal ? amount(value.calories) + " / " + amount(goal.calories) + " kcal"
              : "Đã ăn " + amount(value.calories) + " kcal"}
          </Text>
          {goal && value.calories > goal.calories &&
            <Text style={[type.caption, { color: c.danger }]}>Vượt {amount(value.calories - goal.calories)} kcal</Text>}
        </View>
        {macros.map(([key, label, color]) => {
          const limit = goal?.[key];
          return (
            <View style={{ gap: 4 }} key={key}>
              <View style={styles.labels}>
                <Text style={[type.caption, { color: c.text }]}>{label}</Text>
                <Text style={type.small}>{amount(value[key])}{limit ? " / " + amount(limit) : ""} g</Text>
              </View>
              {!!limit && (
                <View style={[styles.track, { backgroundColor: c.muted }]}>
                  <View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, value[key] / limit * 100)}%`,
                    backgroundColor: c[color] }} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  energy: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 10 },
  kcal: { fontFamily: font.display, flexShrink: 1, maxWidth: "100%" },
  estimate: { width: 108, height: 108, borderRadius: 54, alignSelf: "center", alignItems: "center", justifyContent: "center" },
  ring: { width: 128, height: 128, alignSelf: "center", alignItems: "center", justifyContent: "center" },
  number: { fontFamily: font.display, fontSize: 32, lineHeight: 38, maxWidth: 92 },
  summary: { borderRadius: 24, padding: 20, gap: 20 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  labels: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 4 },
});
