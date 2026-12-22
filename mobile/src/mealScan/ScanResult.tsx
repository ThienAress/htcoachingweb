import type { MealScanResult } from "@htcoaching/contracts";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Field } from "../meals/fields";
import { color, radius, space, type } from "../theme";
import { layout } from "../ui/QueryContent";

const scenarios = {
  plated_meal: "Phần ăn riêng", shared_meal: "Món ăn chung", packaged_food: "Thực phẩm đóng gói",
  drink: "Đồ uống", dessert: "Món tráng miệng", unknown: "",
};
const nutrients = {
  calories: "Năng lượng", protein: "Chất đạm", carb: "Tinh bột", fat: "Chất béo",
};
type Macros = MealScanResult["total"];
type Range = Macros["calories"];
const keys = Object.keys(nutrients) as (keyof Macros)[];
const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const number = (n: number) => format.format(n);
const compact = (m: Macros) => number(m.calories.estimate) + " kcal · Đạm " + number(m.protein.estimate) +
  " g · Tinh bột " + number(m.carb.estimate) + " g · Béo " + number(m.fat.estimate) + " g";

function portion(value: string | undefined, initial: number) {
  const amount = Number(value?.replace(",", "."));
  return value && Number.isFinite(amount) ? Math.max(1, Math.min(3000, amount)) : Math.max(1, initial);
}

function calculate(read: (key: keyof Macros, field: keyof Range) => number): Macros {
  function range(key: keyof Macros) {
    const factor = key === "calories" ? 1 : 10;
    const rounded = (field: keyof Range) => Math.round(read(key, field) * factor) / factor;
    return { min: rounded("min"), estimate: rounded("estimate"), max: rounded("max") };
  }
  return { calories: range("calories"), protein: range("protein"), carb: range("carb"), fat: range("fat") };
}

// Như web, tính điểm theo tỷ lệ năng lượng của từng chất, chỉ điều chỉnh cục bộ.
function balance(total: Macros) {
  const protein = total.protein.estimate * 4;
  const carb = total.carb.estimate * 4;
  const fat = total.fat.estimate * 9;
  const sum = protein + carb + fat;
  if (sum <= 0) return 1;
  const score = (value: number, min: number, max: number, factor: number) => {
    const ratio = Math.round(value * 1000 / sum) / 10;
    return Math.max(1, 10 - Math.max(0, min - ratio, ratio - max) * factor);
  };
  return Math.round(score(protein, 10, 35, 0.35) * 0.3 +
    score(carb, 45, 65, 0.25) * 0.3 + score(fat, 20, 35, 0.35) * 0.4);
}

export function ScanResult({ result }: { result: MealScanResult }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const update = (id: string, value: string) => setValues(old => ({ ...old, [id]: value }));
  const items = result.items.map(item => {
    const initial = Math.max(1, item.portionGrams.estimate);
    const ratio = portion(values[item.id], initial) / initial;
    return { ...item, ...calculate((key, field) => item[key][field] * ratio) };
  });
  const included = result.declaredIngredients.filter(item => item.includedInTotal);
  const total = calculate((key, field) => [...items, ...included].reduce((sum, item) => sum + item[key][field], 0));
  const { scenario, servingsVisible } = result.imageAssessment;
  const score = balance(total);
  const label = score >= 9 ? "Cân đối" : score >= 7 ? "Khá cân đối" : score >= 5 ? "Chưa đều" : "Ít cân đối";
  return (
    <View style={layout.stack}>
      <View style={layout.card}>
        <Text style={type.caption}>ƯỚC TÍNH KHẨU PHẦN</Text>
        <Text style={type.title} accessibilityRole="header">{result.mealName}</Text>
        {scenario !== "unknown" && <Text style={type.small}>{scenarios[scenario]}
          {servingsVisible > 1 ? " · " + servingsVisible + " phần ăn" : ""}</Text>}
        <View style={layout.row}>
          {keys.map(key => {
            const value = total[key];
            const unit = key === "calories" ? " kcal" : " g";
            const amount = number(value.estimate) + unit;
            return (
              <View key={key} style={styles.stat}>
                <Text style={type.small}>{nutrients[key]}</Text>
                <Text style={layout.accent} accessibilityLabel={nutrients[key] + ", " + amount}>{amount}</Text>
                <Text style={type.caption}>{number(value.min)}–{number(value.max)}{unit}</Text>
              </View>
            );
          })}
        </View>
        <Text style={type.label}>Cân bằng dinh dưỡng · {score}/10 · {label}</Text>
        <Text style={type.small}>Điểm dựa trên tỷ lệ năng lượng từ đạm, tinh bột và chất béo.</Text>
      </View>
      {result.declaredIngredients.length > 0 && (
        <View style={layout.card}>
          <Text style={type.heading}>Thành phần đã khai báo</Text>
          {result.declaredIngredients.map((item, index) => (
            <View key={index}>
              <Text style={type.label}>{item.name} · {number(item.grams)} g</Text>
              <Text style={type.small}>{item.includedInTotal ? "Đã tính · " + compact(item)
                : "Thiếu dữ liệu dinh dưỡng, chưa tính vào tổng."}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={type.heading} accessibilityRole="header">Điều chỉnh khẩu phần</Text>
      {items.map(item => (
        <View style={layout.card} key={item.id}>
          <Field label={"Khẩu phần " + item.label + " (g)"} keyboardType="decimal-pad" maxLength={7}
            value={values[item.id] ?? String(item.portionGrams.estimate)}
            onChangeText={text => update(item.id, text)}
            onBlur={() => update(item.id, String(portion(values[item.id], item.portionGrams.estimate)))} />
          <Text style={type.body}>{compact(item)}</Text>
          {!!item.note && <Text style={type.small}>{item.note}</Text>}
        </View>
      ))}
      <Text style={type.small}>{result.disclaimer}</Text>
      <Text style={type.small}>{result.allergyDisclaimer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: { flexBasis: "44%", flexGrow: 1, backgroundColor: color.subtle, padding: space.sm, borderRadius: radius.md },
});
