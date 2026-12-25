import {
  createDefaultTdeeForm, getDefaultCalorieAdjustment, TDEE_INPUT_LIMITS, updateTrainingEvidence,
  type MealTotals, type TdeeForm,
} from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Totals } from "../src/meals/MealList";
import { MacroFields } from "../src/nutrition/MacroFields";
import { decimal, estimate, macros, manualTarget, targetKey } from "../src/nutrition/targets";
import { TdeeResult } from "../src/nutrition/TdeeResult";
import { font, type, useTheme } from "../src/theme";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action, Notice, Page } from "../src/ui/controls";
import { Chip, Input, Segments, Stepper } from "../src/ui/Inputs";
import { amount } from "../src/ui/Nutrition";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";

const fields = [
  ["age", "Tuổi", "tuổi"], ["height", "Chiều cao", "cm"], ["weight", "Cân nặng", "kg"],
] as const;
const goals: Record<string, string> = {
  gain_muscle: "Tăng cơ", gain_weight: "Tăng cân", maintain: "Duy trì", lose_fat: "Giảm mỡ", lose_weight: "Giảm cân",
};

export default function Tdee() {
  const { cacheKey, mode } = useCatalog();
  const cache = useQueryClient();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [form, setForm] = useState<TdeeForm>(createDefaultTdeeForm);
  const [manual, setManual] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [amounts, setAmounts] = useState(macros);
  const [result, setResult] = useState<ReturnType<typeof estimate>>();
  const target = manualTarget(amounts);
  const goal = goals[form.goal]?.toLocaleLowerCase("vi") ?? "";
  const suggested = Number(getDefaultCalorieAdjustment(form.goal));
  const adjustment = decimal(form.customCalorieAdjustment);
  const delta = Number.isFinite(adjustment) ? adjustment : suggested;
  const direction = Math.sign(delta || suggested) || 1;
  const Arrow = expanded ? ChevronUp : ChevronDown;

  function selectTarget(value: MealTotals) {
    const key = targetKey(cacheKey);
    cache.setQueryDefaults(key, { gcTime: Infinity });
    cache.setQueryData(key, value);
    router.push("/meal-builder");
  }
  function reset() {
    setForm(createDefaultTdeeForm());
    setAmounts(macros);
    setExpanded(false);
    setResult(undefined);
    cache.removeQueries({ queryKey: targetKey(cacheKey), exact: true });
  }
  function change(key: keyof TdeeForm, value: string) {
    setResult(undefined);
    if (key === "goal") {
      setForm({ ...form, goal: value, customCalorieAdjustment: getDefaultCalorieAdjustment(value) });
    } else {
      setForm(updateTrainingEvidence(form, key, value));
    }
  }
  function choices(key: keyof TdeeForm, title: string, options: Record<string, string>) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={type.label}>{title}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.chips}>
          {Object.entries(options).map(([value, label]) => (
            <Chip key={value} soft label={label} selected={form[key] === value} onPress={() => change(key, value)} />
          ))}
        </View>
      </View>
    );
  }
  if (!manual && result?.daily) return (
    <TdeeResult result={result} goal={goal} choose={mode === "customer" ? selectTarget : undefined}
      back={() => setResult(undefined)} manual={() => setManual(true)} reset={reset} />
  );
  return (
    <Page tab edge key="form">
      <Header title="Tính TDEE" />
      <View style={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 16 }}>
        <Segments label="Cách tính" value={manual ? "manual" : "auto"}
          options={[["auto", "Tính tự động"], ["manual", "Tự nhập", "Tự nhập dinh dưỡng"]]}
          onChange={key => setManual(key === "manual")} />
      </View>
      <Sheet one flat style={{ gap: 24 }}>
        {manual ? (
          <>
            <Text style={type.title} accessibilityRole="header">Tự nhập dinh dưỡng</Text>
            <MacroFields form={amounts} onChange={setAmounts} />
            {target ? <Totals value={target} /> : <Text style={type.small}>Nhập ít nhất một lượng lớn hơn 0.</Text>}
            {mode === "customer" && (
              <Action big label="Dùng cho thực đơn" disabled={!target} tone="primary"
                onPress={() => target && selectTarget(target)} />
            )}
          </>
        ) : (
          <>
            <View style={{ gap: 12 }}>
              <Text style={type.title} accessibilityRole="header">Cơ thể</Text>
              <View style={{ marginVertical: -2 }}>
                <Segments label="Giới tính" value={form.gender} options={[["Nam", "Nam"], ["Nữ", "Nữ"]]}
                  onChange={gender => change("gender", gender)} />
              </View>
              <View style={styles.fields}>
                {fields.map(([key, label, unit]) => (
                  <View key={key} style={{ flexGrow: 1, flexBasis: 100 * fontScale, gap: 4 }}>
                    <Text style={type.small}>{label}</Text>
                    <Input hideLabel label={key === "age" ? label : label + " (" + unit + ")"}
                      value={form[key]} onChangeText={value => change(key, value)}
                      keyboardType={key === "age" ? "number-pad" : "decimal-pad"} maxLength={6}
                      trailing={<Text style={type.small}>{unit}</Text>} style={{ fontFamily: font.semibold }}
                      boxStyle={{ paddingHorizontal: 12, gap: 4 }} />
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.section}>
              <Text style={type.title} accessibilityRole="header">Vận động</Text>
              {choices("dailyMovement", "Hằng ngày", {
                mostly_seated: "Chủ yếu ngồi", mixed: "Ngồi và đi lại", mostly_moving: "Đi lại nhiều",
                physical_work: "Lao động thể lực",
              })}
              {choices("steps", "Số bước", {
                under_5000: "Dưới 5.000", between_5000_7999: "5.000 đến 7.999", between_8000_11999: "8.000 đến 11.999",
                at_least_12000: "Từ 12.000",
              })}
              {choices("trainingFrequency", "Tập mỗi tuần", {
                none: "Không tập", one_two: "1 đến 2 buổi", three_four: "3 đến 4 buổi", five_plus: "Từ 5 buổi",
              })}
              {form.trainingFrequency !== "none" && (
                <>
                  {choices("trainingDuration", "Mỗi buổi", {
                    under_30: "Dưới 30 phút", between_30_45: "30 đến 45 phút", between_45_60: "45 đến 60 phút",
                    over_60: "Trên 60 phút",
                  })}
                  {choices("trainingIntensity", "Cường độ", { easy: "Nhẹ", moderate: "Vừa", vigorous: "Cao" })}
                </>
              )}
            </View>
            <View style={styles.section}>
              <Text style={type.title} accessibilityRole="header">Mục tiêu</Text>
              {choices("goal", "Bạn muốn", goals)}
              {!!goal && (
                <View style={[{ gap: 12 }, width / fontScale >= 370 && styles.row]}>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={type.label}>{delta === 0 ? "Ăn đủ mức cần" :
                      direction < 0 ? "Ăn ít hơn mức cần" : "Ăn nhiều hơn mức cần"}</Text>
                    <Text style={type.small}>Gợi ý cho {goal}: {amount(Math.abs(suggested))} kcal</Text>
                  </View>
                  <Stepper label="50 kcal" value={Math.abs(delta)} min={0} max={TDEE_INPUT_LIMITS.calorieAdjustment.max}
                    step={50} large onChange={value => change("customCalorieAdjustment", String(direction * value))} />
                </View>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={"Công thức: " + form.formula}
                accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.disclosure}>
                <Text style={[type.label, { flex: 1 }]}>Công thức: {form.formula}</Text>
                <Arrow size={20} color={c.secondary} />
              </Pressable>
              {expanded && (
                <>
                  <Text style={type.body}>Biết tỷ lệ mỡ thì chọn Katch-McArdle để sát hơn.</Text>
                  {choices("formula", "Công thức tính", { "Mifflin-St Jeor": "Mifflin-St Jeor", "Katch-McArdle": "Katch-McArdle" })}
                  {form.formula === "Katch-McArdle" && (
                    <Input label="Tỉ lệ mỡ (%)" value={form.bodyfat} maxLength={5}
                      onChangeText={value => change("bodyfat", value)} keyboardType="decimal-pad" />
                  )}
                  <Input label="Điều chỉnh năng lượng (kcal)" value={form.customCalorieAdjustment}
                    maxLength={7} onChangeText={value => change("customCalorieAdjustment", value)} />
                </>
              )}
            </View>
            {result?.error && <Notice>{result.error}</Notice>}
            <Action big label="Tính TDEE" accessibilityLabel="Tính nhu cầu năng lượng"
              tone="primary" onPress={() => setResult(estimate(form))} />
          </>
        )}
        <Action small tone="link" label="Đặt lại" onPress={reset} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  section: { gap: 16 },
  fields: { gap: 8, flexDirection: "row", flexWrap: "wrap" },
  chips: { columnGap: 8, rowGap: 4, marginVertical: -2, flexDirection: "row", flexWrap: "wrap" },
  disclosure: { minHeight: 48, flexDirection: "row", gap: 8, alignItems: "center", marginVertical: -2 },
});
