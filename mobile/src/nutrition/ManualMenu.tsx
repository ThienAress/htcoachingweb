import type { CatalogFoodItem, MealTotals, SavedPlan, SavedPlanRequest } from "@htcoaching/contracts";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Chip, GramStepper, Input } from "../ui/Inputs";
import { amount, EnergyCard } from "../ui/Nutrition";
import { IconButton } from "../ui/Surfaces";
import { FoodPicker } from "./FoodPicker";
import { SaveDraft } from "./SaveDraft";
import { decimal, macroText } from "./targets";
import { Text } from "../ui/Text";
import { Problem } from "../ui/Notice";

type Portion = { id: string; label: string; nutrients: Omit<MealTotals, "calories">; grams: string };
type DraftMeal = { name: string; foods: Portion[]; type: SavedPlanRequest["meals"][number]["type"] };
type Props = {
  reviewedAt: string; offline: boolean; canSave: boolean; locked: boolean; onLock: (locked: boolean) => void; target?: MealTotals;
  replacing?: SavedPlan;
};
const kinds = { breakfast: "Sáng", lunch: "Trưa", dinner: "Tối", snack: "Phụ", other: "Khác" };
const names: Partial<Record<string, string>> = {
  breakfast: "Bữa sáng", lunch: "Bữa trưa", dinner: "Bữa tối", snack: "Bữa phụ",
};
const empty = (): DraftMeal => ({ name: "", foods: [], type: "other" });
/** Mở lại món đang lưu. Dinh dưỡng của khẩu phần quy về 100 g để tính thử khi đổi khối lượng, máy chủ tính lại lúc lưu. */
const saved = ({ name, foods }: SavedPlan["meals"][number]): DraftMeal => ({
  name, type: (Object.keys(kinds) as DraftMeal["type"][]).find(key => [kinds[key], names[key]].includes(name)) ?? "other",
  foods: foods.map(({ foodId, label, amountGrams, nutrition: { protein, carb, fat } }) => ({
    id: foodId, label, grams: String(amountGrams).replace(".", ","),
    nutrients: { protein: protein / amountGrams * 100, carb: carb / amountGrams * 100, fat: fat / amountGrams * 100 },
  })),
});
const amountValid = (value: string) => decimal(value) >= 1 && decimal(value) <= 1000;
const title = (meal: DraftMeal, index: number) => meal.name.trim() || names[meal.type] || "Bữa " + (index + 1);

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

function FoodRow({ food, locked, divider, change, remove }: {
  food: Portion; locked: boolean; divider: boolean; change: (grams: string) => void; remove: () => void;
}) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const row = width / fontScale >= 380;
  const valid = amountValid(food.grams);
  return (
    <View style={[styles.food, divider && { borderTopWidth: 1, borderColor: c.border }]}>
      <View style={row && styles.line}>
        <View style={[styles.line, { flex: row ? 1 : undefined, gap: 0 }]}>
          <View style={{ flex: 1 }}>
            <Text style={type.label}>{food.label}</Text>
            {valid && <Text style={type.small}>{amount(sum([food]).calories)} kcal</Text>}
          </View>
          <IconButton label={"Bỏ " + food.label} disabled={locked} onPress={remove}>
            <Trash2 size={18} color={c.secondary} />
          </IconButton>
        </View>
        <GramStepper label={food.label} inputLabel={food.label + " (g)"} max={1000} maxLength={6} disabled={locked}
          value={food.grams} onChange={change} />
      </View>
      <Problem>{!valid && "Khối lượng từ 1 đến 1.000 g."}</Problem>
    </View>
  );
}

export function ManualMenu({ locked, target, ...props }: Props) {
  const c = useTheme();
  const { replacing } = props;
  const [original] = useState(() => replacing?.meals.length ? replacing.meals.map(saved) : [empty()]);
  const [meals, setMeals] = useState(original);
  const [selecting, setSelecting] = useState<number>();
  const [renaming, setRenaming] = useState<number>();
  const allFoods = meals.flatMap(meal => meal.foods);
  const ready = meals.every(meal => meal.foods.length > 0) && allFoods.every(food => amountValid(food.grams));
  const payload = meals.map((meal, index) => ({
    key: "meal-" + (index + 1), name: title(meal, index), type: meal.type,
    foods: meal.foods.map(({ id, grams }) => ({ foodId: id, amountGrams: decimal(grams) })),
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
      {meals.map((meal, index) => {
        const name = title(meal, index);
        const total = meal.foods.length > 0 && meal.foods.every(food => amountValid(food.grams)) && sum(meal.foods);
        const adding = selecting === index;
        const blocked = locked || meal.foods.length >= 8 || allFoods.length >= 30 || props.offline;
        const add = name.replace(/^Bữa/, "bữa");
        return (
          <View key={index} style={{ gap: 12 }}>
            <View style={styles.line}>
              <View style={{ flex: 1 }}>
                <Text style={type.title} accessibilityRole="header">{name}</Text>
                {total && <Text style={type.small}>{amount(total.calories)} kcal, {macroText(total, "đạm")}</Text>}
              </View>
              <IconButton label={(renaming === index ? "Đóng sửa bữa " : "Sửa bữa ") + (index + 1)} soft disabled={locked}
                selected={renaming === index} onPress={() => setRenaming(renaming === index ? undefined : index)}>
                <Pencil size={18} color={renaming === index ? c.primary : c.text} />
              </IconButton>
            </View>
            {(renaming === index || !meal.foods.length) && (
              <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel={"Loại bữa " + (index + 1)}>
                {(Object.keys(kinds) as DraftMeal["type"][]).map(key => (
                  <Chip key={key} soft label={kinds[key]} accessibilityLabel={names[key] ?? "Bữa khác"} selected={meal.type === key}
                    disabled={locked} onPress={() => update(index, { type: key })} />
                ))}
              </View>
            )}
            {renaming === index && (
              <>
                <Input label={"Tên bữa " + (index + 1)} placeholder={name} maxLength={80}
                  value={meal.name} onChangeText={text => update(index, { name: text })} editable={!locked} />
                {meals.length > 1 && <Action small tone="danger" label={"Bỏ bữa " + (index + 1)} disabled={locked}
                  style={{ alignSelf: "flex-start" }} onPress={() => {
                    setSelecting(undefined);
                    setRenaming(undefined);
                    setMeals(meals.filter((_, i) => i !== index));
                  }} />}
              </>
            )}
            {meal.foods.map((food, row) => (
              <FoodRow key={food.id} food={food} locked={locked} divider={row > 0}
                change={grams => update(index, {
                  foods: meal.foods.map(item => item.id === food.id ? { ...item, grams } : item),
                })}
                remove={() => update(index, { foods: meal.foods.filter(item => item.id !== food.id) })} />
            ))}
            <Action label={adding ? "Đóng tìm kiếm" : "Thêm món vào " + add} disabled={blocked}
              icon={!adding && <Search size={18} color={blocked ? c.secondary : c.text} />}
              onPress={() => setSelecting(adding ? undefined : index)} />
            {adding && <FoodPicker reviewedAt={props.reviewedAt} selected={meal.foods.map(food => food.id)}
              onPick={item => pick(index, item)} disabled={locked || props.offline} />}
          </View>
        );
      })}
      <Action label="Thêm bữa" disabled={locked || meals.length >= 6 || allFoods.length >= 30}
        icon={<Plus size={18} color={c.text} />} onPress={() => setMeals([...meals, empty()])} />
      {ready ? (
        <>
          <EnergyCard label="Tổng cả ngày" value={sum(allFoods)} target={target?.calories} />
          <SaveDraft {...props} meals={payload} unchanged={meals === original} target={replacing && target ? target : null} />
        </>
      ) : allFoods.length > 0 && meals.some(meal => !meal.foods.length) && (
        <Text style={type.small}>Bữa nào cũng cần ít nhất một món thì mới lưu được thực đơn.</Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  kinds: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 4 },
  food: { paddingVertical: 8, gap: 8 },
});
