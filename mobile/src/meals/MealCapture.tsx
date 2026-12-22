import type { MealEntry, MealRequest, PlannedMeal } from "@htcoaching/contracts";
import { useRef, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { color, space, type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { fullDate } from "../ui/dates";
import { layout } from "../ui/QueryContent";
import { CatalogPicker, Choice, Field } from "./fields";
import { PhotoPicker, type SelectedPhoto } from "./PhotoPicker";
import type { MealQueue } from "./queue";
import type { MealJob } from "./storage";

const statuses = [
  ["eaten", "Đã ăn"], ["changed", "Đã điều chỉnh"], ["skipped", "Bỏ bữa"],
] as const;
const modes = [
  ["manual", "Ghi nhanh"], ["follow_plan", "Theo thực đơn"], ["recipe", "Công thức"],
] as const;

export type Editor = { camera?: boolean; entry?: MealEntry; pending?: MealJob; planned?: PlannedMeal };
type Props = Editor & {
  queue: MealQueue;
  dateKey: string;
  dateError?: string;
  available: PlannedMeal[];
  close: () => void;
};

function initialAmounts(meal?: PlannedMeal, entry?: MealEntry, body?: MealRequest) {
  const actual = body?.mode === "follow_plan" ? body.adjustments : entry?.actualFoods;
  return Object.fromEntries((meal?.foods ?? []).map(food => {
    const grams = actual?.find(item => item.foodId === food.foodId)?.amountGrams;
    return [food.foodId, String(grams ?? food.amountGrams)];
  }));
}

export function MealCapture({ camera, queue, dateKey, dateError, available, entry, pending, planned, close }: Props) {
  const original = pending?.body ?? entry;
  const [mode, setMode] = useState<MealRequest["mode"]>(original?.mode ?? (planned ? "follow_plan" : "manual"));
  const [meal, setMeal] = useState(planned ?? available[0]);
  const [amounts, setAmounts] = useState(() => initialAmounts(meal, entry, pending?.body));
  const [status, setStatus] = useState(original?.status ?? "eaten");
  const [name, setName] = useState(original?.mode === "manual" ? original.mealName ?? "" : "");
  const [description, setDescription] = useState(original?.mode === "manual" ? original.description : "");
  const [recipe, setRecipe] = useState(original?.mode === "recipe" && original.recipeId
    ? { id: original.recipeId, label: pending?.label ?? entry?.label ?? "" } : undefined);
  const [search, setSearch] = useState(false);
  const [note, setNote] = useState(original?.note ?? "");
  const [photo, setPhoto] = useState<SelectedPhoto>({});
  const [message, setMessage] = useState("");
  const problem = dateError ?? message;
  const saving = useRef(false);

  function details(): { body: MealRequest; label: string } {
    if (mode === "manual") {
      if (!name.trim() || !description.trim()) throw new ApiError("Hãy nhập tên bữa ăn và món đã ăn.");
      return {
        label: name.trim(),
        body: { mode, mealName: name.trim(), description: description.trim(), status: "eaten" },
      };
    }
    if (mode === "recipe") {
      if (!recipe) throw new ApiError("Hãy chọn một công thức.");
      return { label: recipe.label, body: { mode, recipeId: recipe.id, status: "eaten" } };
    }
    if (!meal) throw new ApiError("Hãy chọn một bữa trong thực đơn.");
    const adjustments = meal.foods.map(({ foodId, label }) => {
      const text = amounts[foodId]?.trim().replace(",", ".") ?? "";
      const amountGrams = Number(text);
      if (!/^\d+(?:\.\d+)?$/.test(text) || amountGrams < 1 || amountGrams > 1000) {
        throw new ApiError("Nhập từ 1 đến 1.000 gam cho " + label + ".");
      }
      return { foodId, amountGrams };
    });
    return {
      label: meal.name,
      body: { mode, plannedMealKey: meal.key, status, ...(adjustments.length ? { adjustments } : {}) },
    };
  }

  function save() {
    if (saving.current || photo.picking || dateError) return;
    saving.current = true;
    try {
      const { body, label } = details();
      const photoId = photo.removed ? null : original?.photoId;
      queue.enqueue({
        dateKey, entryId: pending?.id ?? entry?.entryId, label,
        body: { ...body, note: note.trim(), ...(photoId !== undefined ? { photoId } : {}) },
        source: photo.source, keepPhoto: !photo.removed,
      });
      close();
    } catch (error) {
      setMessage(userMessage(error, "Chưa lưu được bữa ăn trên máy. Vui lòng kiểm tra dung lượng và thử lại."));
      saving.current = false;
    }
  }

  return (
    <Modal onRequestClose={close} animationType="slide">
      <Page>
        <View style={layout.stack}>
          <View style={layout.row}>
            <Text style={type.screen} accessibilityRole="header">{original ? "Sửa bữa ăn" : "Bữa ăn mới"}</Text>
            <Action label="Huỷ" onPress={close} />
          </View>
          <Text style={type.small}>{fullDate.format(new Date(dateKey + "T12:00:00+07:00"))}</Text>
        </View>
        {!original && !planned && (
          <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Cách ghi bữa ăn">
            {modes.map(([key, label]) => (key !== "follow_plan" || available.length > 0) && (
              <Choice key={key} label={label} selected={mode === key} onPress={() => {
                setMode(key);
                setMessage("");
              }} />
            ))}
          </View>
        )}
        {mode === "manual" && (
          <View style={layout.stack}>
            <Field label="Tên bữa ăn" value={name} onChangeText={setName} maxLength={80} placeholder="Ví dụ, Bữa trưa" />
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Chọn nhanh tên bữa">
              {["Bữa sáng", "Bữa trưa", "Bữa tối", "Bữa phụ"].map(label => (
                <Choice pair label={label} key={label} selected={name === label} onPress={() => setName(label)} />
              ))}
            </View>
            <Field label="Món đã ăn" value={description} onChangeText={setDescription} multiline maxLength={240}
              placeholder="Ví dụ, cơm gạo lứt, cá và rau luộc" />
            <Action label={search ? "Đóng danh sách" : "Thêm từ danh sách thực phẩm"} onPress={() => setSearch(!search)} />
            {search && <CatalogPicker kind="foods" onSelect={item => {
              const text = [description.trim(), item.label].filter(Boolean).join(", ");
              if (text.length > 240) return setMessage("Mô tả món ăn tối đa 240 ký tự.");
              setDescription(text);
              setSearch(false);
              setMessage("");
            }} />}
          </View>
        )}
        {mode === "recipe" && (
          <View style={layout.stack}>
            {recipe ? (
              <>
                <Text style={type.heading}>{recipe.label}</Text>
                <Action label="Đổi công thức" onPress={() => setRecipe(undefined)} />
              </>
            ) : <CatalogPicker kind="recipes" onSelect={setRecipe} />}
          </View>
        )}
        {mode === "follow_plan" && (
          <View style={layout.stack}>
            {planned ? <Text style={type.heading}>{planned.name}</Text> : (
              <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Bữa trong thực đơn">
                {available.map(option => (
                  <Choice pair key={option.key} label={option.name} selected={option.key === meal?.key}
                    onPress={() => { setMeal(option); setAmounts(initialAmounts(option)); }} />
                ))}
              </View>
            )}
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Trạng thái bữa ăn">
              {statuses.map(([key, label]) => (
                <Choice key={key} label={label} selected={status === key} onPress={() => setStatus(key)} />
              ))}
            </View>
            {status !== "skipped" && meal?.foods.map(food => (
              <Field label={"Số gam " + food.label} key={food.foodId} value={amounts[food.foodId]} maxLength={8}
                keyboardType="decimal-pad" onChangeText={value => setAmounts({ ...amounts, [food.foodId]: value })} />
            ))}
          </View>
        )}
        <PhotoPicker camera={camera} photo={photo} change={setPhoto} local={pending ? queue.photo(pending) : undefined}
          storedId={original?.photoId ?? undefined} />
        <Field label="Ghi chú" value={note} maxLength={240} multiline onChangeText={setNote}
          placeholder="Thêm thông tin nếu cần" />
        {problem ? <Notice>{problem}</Notice> : null}
        <Action label="Lưu bữa ăn" onPress={save} tone="primary" disabled={photo.picking || !!dateError} />
      </Page>
    </Modal>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: "row", gap: space.sm, flexWrap: "wrap", backgroundColor: color.bg },
});
