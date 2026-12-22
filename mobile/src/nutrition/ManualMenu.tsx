import type { CatalogFoodItem, MealTotals, SavedPlanRequest } from "@htcoaching/contracts";
import { useState } from "react";
import { Text, View } from "react-native";
import { Choice, Field } from "../meals/fields";
import { Totals } from "../meals/MealList";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { FoodPicker } from "./FoodPicker";
import { SaveDraft } from "./SaveDraft";
import { decimal } from "./targets";

type Portion = { id: string; label: string; nutrients: MealTotals; grams: string };
type DraftMeal = { name: string; foods: Portion[]; type: SavedPlanRequest["meals"][number]["type"] };
type Props = {
  reviewedAt: string; offline: boolean; canSave: boolean; locked: boolean; onLock: (locked: boolean) => void;
};
const kinds = { breakfast: "Sáng", lunch: "Trưa", dinner: "Tối", snack: "Bữa phụ", other: "Khác" };
const empty = (): DraftMeal => ({ name: "", foods: [], type: "other" });
const amountValid = (value: string) => decimal(value) >= 1 && decimal(value) <= 1000;

function sum(foods: Portion[]) {
  const totals = { protein: 0, carb: 0, fat: 0, calories: 0 };
  for (const food of foods) {
    const factor = Math.round(decimal(food.grams) * 10) / 1000;
    for (const key of ["protein", "carb", "fat"] as const) {
      totals[key] += Math.round(food.nutrients[key] * factor * 10) / 10;
    }
  }
  totals.calories = (totals.protein + totals.carb) * 4 + totals.fat * 9;
  return totals;
}

export function ManualMenu({ locked, ...props }: Props) {
  const [meals, setMeals] = useState([empty()]);
  const [selecting, setSelecting] = useState<number>();
  const allFoods = meals.flatMap(meal => meal.foods);
  const ready = meals.every(meal => meal.foods.length > 0) && allFoods.every(food => amountValid(food.grams));
  const payload = meals.map(({ name, foods, type }, index) => ({
    key: "meal-" + (index + 1), name: name.trim() || "Bữa " + (index + 1), type,
    foods: foods.map(({ id, grams }) => ({ foodId: id, amountGrams: decimal(grams) })),
  }));
  function update(index: number, data: Partial<DraftMeal>) {
    setMeals(meals.map((meal, i) => i === index ? { ...meal, ...data } : meal));
  }
  function pick(index: number, item: CatalogFoodItem) {
    const meal = meals[index];
    if (!meal || !item.nutrients || meal.foods.some(food => food.id === item.id)) return;
    update(index, { foods: [...meal.foods, { ...item, nutrients: item.nutrients, grams: "100" }] });
    setSelecting(undefined);
  }
  return (
    <>
      {meals.map((meal, index) => (
        <View key={index} style={layout.card}>
          <Field label={"Tên bữa " + (index + 1)} placeholder={"Bữa " + (index + 1)} maxLength={80}
            value={meal.name} onChangeText={name => update(index, { name })} editable={!locked} />
          <View style={layout.row}>
            {(Object.keys(kinds) as DraftMeal["type"][]).map(key => (
              <Choice key={key} label={kinds[key]} selected={meal.type === key}
                disabled={locked} onPress={() => update(index, { type: key })} />
            ))}
          </View>
          {meal.foods.map(food => (
            <View key={food.id} style={layout.stack}>
              <Field label={food.label + " (g)"} value={food.grams} keyboardType="decimal-pad" maxLength={6}
                editable={!locked} onChangeText={grams => update(index, {
                  foods: meal.foods.map(row => row.id === food.id ? { ...row, grams } : row),
                })} />
              {!amountValid(food.grams) && <Notice>Khối lượng từ 1 đến 1.000 g.</Notice>}
              <Action label={"Bỏ " + food.label} disabled={locked}
                onPress={() => update(index, { foods: meal.foods.filter(row => row.id !== food.id) })} />
            </View>
          ))}
          {!!meal.foods.length && meal.foods.every(food => amountValid(food.grams)) && <Totals value={sum(meal.foods)} />}
          <Action label={selecting === index ? "Đóng tìm kiếm" : "Thêm món vào bữa " + (index + 1)}
            disabled={locked || meal.foods.length >= 8 || allFoods.length >= 30 || props.offline}
            onPress={() => setSelecting(selecting === index ? undefined : index)} />
          {selecting === index && <FoodPicker reviewedAt={props.reviewedAt} selected={meal.foods.map(food => food.id)}
            onPick={item => pick(index, item)} disabled={locked || props.offline} />}
          {meals.length > 1 && <Action label={"Bỏ bữa " + (index + 1)} disabled={locked} onPress={() => {
            setSelecting(undefined);
            setMeals(meals.filter((_, i) => i !== index));
          }} />}
        </View>
      ))}
      <Action label="Thêm bữa" disabled={locked || meals.length >= 6 || allFoods.length >= 30}
        onPress={() => setMeals([...meals, empty()])} />
      {ready && (
        <>
          <Text style={type.heading}>Tổng cả ngày</Text>
          <Totals value={sum(allFoods)} />
          <SaveDraft {...props} meals={payload} target={null} />
        </>
      )}
    </>
  );
}
