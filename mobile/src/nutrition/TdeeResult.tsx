import type { MealTotals } from "@htcoaching/contracts";
import CircleCheckBig from "lucide-react-native/icons/circle-check-big";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { font, type, useTheme } from "../theme";
import { Action, Page } from "../ui/controls";
import { amount, MacroBar } from "../ui/Nutrition";
import { layout } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import type { estimate } from "./targets";

const bands: Record<string, string> = {
  sedentary: "Ít vận động", light: "Vận động nhẹ", moderate: "Vận động vừa",
  active: "Vận động nhiều", very_active: "Vận động rất nhiều",
};
const planLabels: Record<string, string> = {
  "Low-carb": "Ít tinh bột", "Moderate-carb": "Tinh bột vừa", "High-carb": "Nhiều tinh bột",
};

type Props = {
  result: Extract<ReturnType<typeof estimate>, { calories: number }>;
  goal: string;
  choose?: (value: MealTotals) => void;
  back: () => void;
  manual: () => void;
  reset: () => void;
};

export function TdeeResult({ result, goal, choose, back, manual, reset }: Props) {
  const [selected, setSelected] = useState("Moderate-carb");
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const { daily, bmr, calories, band } = result;
  const selectedGrams = result.plans[selected];
  const adjustment = calories - daily.estimate;
  const metrics = [
    [amount(bmr), "chuyển hóa cơ bản (BMR)"],
    [amount(daily.estimate), "để giữ cân"],
    [(adjustment > 0 ? "+" : "") + amount(adjustment), "để " + goal],
  ] as const;
  return (
    <Page tab edge>
      <Header title="Kết quả TDEE" onBack={back} />
      <View style={styles.intro}>
        <Sheet ink style={{ padding: 20, borderRadius: 24 }}>
          <Text style={[type.body, { color: c.silver }]}>Mục tiêu {goal}, mỗi ngày</Text>
          <View accessible accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.energy}
            accessibilityLabel={"Mục tiêu " + calories + " kcal mỗi ngày"}>
            <Text style={[styles.kcal, { color: c.white }]}>{amount(calories)}</Text>
            <Text style={[type.title, { color: c.white }]}>kcal</Text>
          </View>
          <View style={styles.metrics}>
            {metrics.map(([number, name]) => (
              <View key={name} style={{ flexGrow: 1, flexBasis: 84 * fontScale }}>
                <Text style={[type.title, { color: c.white }]}>{number}</Text>
                <Text style={[type.small, { color: c.silver, lineHeight: 18 }]}>{name}</Text>
              </View>
            ))}
          </View>
        </Sheet>
      </View>
      <Sheet one flat style={{ gap: 16 }}>
        <View>
          <Text accessibilityRole="header" style={type.title}>Chọn cách chia dinh dưỡng</Text>
          <Text style={[type.body, { color: c.secondary }]}>Tổng calo như nhau, khác ở lượng tinh bột và chất béo.</Text>
        </View>
        {Object.entries(result.plans).map(([key, grams]) => {
          const checked = key === selected;
          const label = planLabels[key] ?? "Cách chia khác";
          const value = { ...grams, calories };
          const summary = "Đạm " + amount(grams.protein) + " g, tinh bột " + amount(grams.carb) +
            " g, béo " + amount(grams.fat) + " g";
          return (
            <View style={layout.stack} key={key}>
              <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityHint={summary}
                accessibilityState={{ checked }} onPress={() => setSelected(key)}
                style={[styles.plan, { backgroundColor: c.muted, borderColor: checked ? c.brand : c.muted }]}>
                <View style={styles.head}>
                  <Text style={[type.label, { flex: 1 }]}>{label}</Text>
                  {checked && <CircleCheckBig color={c.primary} size={22} />}
                </View>
                <MacroBar value={value} height={10} />
                <Text style={type.small}>{summary}</Text>
              </Pressable>
              {choose && (
                <Action label={"Chọn " + label.toLocaleLowerCase("vi")} onPress={() => choose(value)} />
              )}
            </View>
          );
        })}
        {choose && selectedGrams && (
          <Action big tone="primary" label="Dùng cho thực đơn" style={{ marginTop: 8 }}
            onPress={() => choose({ ...selectedGrams, calories })} />
        )}
        <Text style={[type.small, { textAlign: "center" }]}>Đây là số ước tính. HLV có thể chỉnh cho bạn.</Text>
        <Text style={type.small}>
          {bands[band]} · Khoảng ước tính {amount(daily.range.min)}–{amount(daily.range.max)} kcal
        </Text>
        <Action label="Tự nhập dinh dưỡng" onPress={manual} />
        <Action small tone="link" label="Đặt lại" onPress={reset} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  energy: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 10 },
  kcal: { fontFamily: font.display, fontSize: 52, lineHeight: 64, maxWidth: "100%" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 25 },
  plan: { borderRadius: 18, borderWidth: 2, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
});
