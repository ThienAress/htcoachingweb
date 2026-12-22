import {
  createDefaultTdeeForm, getDefaultCalorieAdjustment, updateTrainingEvidence, type MealTotals, type TdeeForm,
} from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Choice, Field } from "../src/meals/fields";
import { Totals } from "../src/meals/MealList";
import { MacroFields } from "../src/nutrition/MacroFields";
import { estimate, macros, manualTarget, targetKey } from "../src/nutrition/targets";
import { type } from "../src/theme";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";

const bands: Record<string, string> = {
  sedentary: "Ít vận động", light: "Vận động nhẹ", moderate: "Vận động vừa",
  active: "Vận động nhiều", very_active: "Vận động rất nhiều",
};
const planLabels: Record<string, string> = {
  "Low-carb": "Ít tinh bột", "Moderate-carb": "Tinh bột vừa", "High-carb": "Nhiều tinh bột",
};
const fields = { age: "Tuổi", height: "Chiều cao (cm)", weight: "Cân nặng (kg)" };

export default function Tdee() {
  const { cacheKey, mode } = useCatalog();
  const cache = useQueryClient();
  const [form, setForm] = useState<TdeeForm>(createDefaultTdeeForm);
  const [manual, setManual] = useState(false);
  const [amounts, setAmounts] = useState(macros);
  const [result, setResult] = useState<ReturnType<typeof estimate>>();
  const target = manualTarget(amounts);

  function selectTarget(value: MealTotals) {
    // Màn tạo thực đơn chỉ đọc mục tiêu sau khi tải xong điều kiện ăn.
    const key = targetKey(cacheKey);
    cache.setQueryDefaults(key, { gcTime: Infinity });
    cache.setQueryData(key, value);
    router.push("/meal-builder");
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
      <View style={layout.stack}>
        <Text style={type.label}>{title}</Text>
        <View style={layout.row}>
          {Object.entries(options).map(([value, label]) => (
            <Choice key={value} label={label} selected={form[key] === value} onPress={() => change(key, value)} />
          ))}
        </View>
      </View>
    );
  }
  return (
    <Page tab>
      <TrackingHeader title="Nhu cầu năng lượng (TDEE)" />
      <View style={layout.row}>
        <Choice label="Tính tự động" selected={!manual} onPress={() => setManual(false)} />
        <Choice label="Tự nhập dinh dưỡng" selected={manual} onPress={() => setManual(true)} />
        <Action label="Đặt lại" onPress={() => {
          setForm(createDefaultTdeeForm());
          setAmounts(macros);
          setResult(undefined);
          cache.removeQueries({ queryKey: targetKey(cacheKey), exact: true });
        }} />
      </View>
      {manual ? (
        <View style={layout.card}>
          <MacroFields form={amounts} onChange={setAmounts} />
          {target ? <Totals value={target} /> : <Text style={type.small}>Nhập ít nhất một lượng lớn hơn 0.</Text>}
          {mode === "customer" && (
            <Action label="Dùng cho thực đơn" disabled={!target} tone="primary" onPress={() => target && selectTarget(target)} />
          )}
        </View>
      ) : (
        <>
          <View style={layout.card}>
            {choices("gender", "Giới tính", { Nam: "Nam", Nữ: "Nữ" })}
            <View style={layout.row}>
              {(Object.keys(fields) as (keyof typeof fields)[]).map(key => (
                <Field key={key} label={fields[key]} value={form[key]} onChangeText={value => change(key, value)}
                  keyboardType={key === "age" ? "number-pad" : "decimal-pad"} maxLength={6} />
              ))}
            </View>
            {choices("formula", "Công thức", { "Mifflin-St Jeor": "Mifflin-St Jeor", "Katch-McArdle": "Katch-McArdle" })}
            {form.formula === "Katch-McArdle" && <Field label="Tỉ lệ mỡ (%)" value={form.bodyfat} maxLength={5}
              onChangeText={value => change("bodyfat", value)} keyboardType="decimal-pad" />}
          </View>
          <View style={layout.card}>
            {choices("dailyMovement", "Vận động hằng ngày", {
              mostly_seated: "Chủ yếu ngồi", mixed: "Ngồi và đi lại", mostly_moving: "Thường xuyên đi lại",
              physical_work: "Lao động thể lực",
            })}
            {choices("steps", "Số bước mỗi ngày", {
              under_5000: "Dưới 5.000", between_5000_7999: "5.000–7.999", between_8000_11999: "8.000–11.999",
              at_least_12000: "Từ 12.000",
            })}
            {choices("trainingFrequency", "Tập mỗi tuần", {
              none: "Không tập", one_two: "1–2 buổi", three_four: "3–4 buổi", five_plus: "Từ 5 buổi",
            })}
            {form.trainingFrequency !== "none" && (
              <>
                {choices("trainingDuration", "Thời lượng mỗi buổi", {
                  under_30: "Dưới 30 phút", between_30_45: "30–45 phút", between_45_60: "45–60 phút", over_60: "Trên 60 phút",
                })}
                {choices("trainingIntensity", "Cường độ tập", { easy: "Nhẹ", moderate: "Vừa", vigorous: "Cao" })}
              </>
            )}
          </View>
          <View style={layout.card}>
            {choices("goal", "Mục tiêu", {
              gain_muscle: "Tăng cơ", gain_weight: "Tăng cân", maintain: "Duy trì", lose_fat: "Giảm mỡ", lose_weight: "Giảm cân",
            })}
            <Field label="Điều chỉnh năng lượng (kcal)" value={form.customCalorieAdjustment}
              maxLength={7} onChangeText={value => change("customCalorieAdjustment", value)} />
            <Action label="Tính nhu cầu năng lượng" tone="primary" onPress={() => setResult(estimate(form))} />
          </View>
          {result?.error && <Notice>{result.error}</Notice>}
          {result?.daily && (
            <View style={layout.card} accessibilityLiveRegion="polite">
              <Text style={type.heading}>Mục tiêu {result.calories} kcal mỗi ngày</Text>
              <Text style={type.body}>Chuyển hóa cơ bản (BMR) · {result.bmr} kcal</Text>
              <Text style={type.body}>{bands[result.band]} · {result.daily.estimate} kcal</Text>
              <Text style={type.small}>Khoảng ước tính {result.daily.range.min}–{result.daily.range.max} kcal</Text>
              {Object.entries(result.plans).map(([key, grams]) => {
                const value = { ...grams, calories: result.calories };
                return (
                  <View style={layout.stack} key={key}>
                    <Text style={type.label}>{planLabels[key]} ({key})</Text>
                    <Totals value={value} />
                    {mode === "customer" && (
                      <Action label={"Chọn " + (planLabels[key] ?? key).toLocaleLowerCase("vi")} onPress={() => selectTarget(value)} />
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
    </Page>
  );
}
