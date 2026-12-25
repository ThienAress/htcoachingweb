import type { MealEntry, MealRequest, PlannedMeal } from "@htcoaching/contracts";
import { useRef, useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { space, type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { fullDate, vietnamDateKey } from "../ui/dates";
import { Chip, Segments } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useReducedMotion } from "../ui/useAccessibility";
import type { MealDraft } from "./MealLaunch";
import { CatalogPicker, Choice, Field } from "./fields";
import { PhotoPicker, type SelectedPhoto } from "./PhotoPicker";
import type { MealQueue } from "./queue";
import type { MealJob } from "./storage";

const statuses = [
  ["eaten", "Đã ăn"], ["changed", "Đã điều chỉnh"], ["skipped", "Bỏ bữa"],
] as const;
const modes = [
  ["manual", "Tự nhập"], ["follow_plan", "Thực đơn"], ["recipe", "Công thức"],
] as const;

export type Editor = { draft?: MealDraft; camera?: boolean; entry?: MealEntry; pending?: MealJob; planned?: PlannedMeal };
type Props = Editor & {
  queue: MealQueue;
  dateKey: string;
  dateError?: string;
  available: PlannedMeal[];
  close: () => void;
};

// Đoán bữa theo giờ Việt Nam khi ghi cho hôm nay, vẫn đổi được bằng một lần chạm.
function mealNow(dateKey: string) {
  if (dateKey !== vietnamDateKey()) return "";
  const hour = new Date(Date.now() + 7 * 3_600_000).getUTCHours();
  return hour < 10 ? "Bữa sáng" : hour < 14 ? "Bữa trưa" : hour < 17 ? "Bữa phụ" : "Bữa tối";
}

function initialAmounts(meal?: PlannedMeal, entry?: MealEntry, body?: MealRequest) {
  const actual = body?.mode === "follow_plan" ? body.adjustments : entry?.actualFoods;
  return Object.fromEntries((meal?.foods ?? []).map(food => {
    const grams = actual?.find(item => item.foodId === food.foodId)?.amountGrams;
    return [food.foodId, String(grams ?? food.amountGrams)];
  }));
}

export function MealCapture({ draft, camera, queue, dateKey, dateError, available, entry, pending, planned, close }: Props) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const original = pending?.body ?? entry;
  const [mode, setMode] = useState<MealRequest["mode"]>(original?.mode ?? (planned ? "follow_plan" : draft?.recipe ? "recipe" : "manual"));
  const [meal, setMeal] = useState(planned ?? available[0]);
  const [amounts, setAmounts] = useState(() => initialAmounts(meal, entry, pending?.body));
  const [status, setStatus] = useState(original?.status ?? "eaten");
  const [name, setName] = useState(original ? (original.mode === "manual" ? original.mealName ?? "" : "") : mealNow(dateKey));
  const [description, setDescription] = useState(original?.mode === "manual" ? original.description : draft?.description ?? "");
  const [recipe, setRecipe] = useState(original?.mode === "recipe" && original.recipeId
    ? { id: original.recipeId, label: pending?.label ?? entry?.label ?? "" } : draft?.recipe);
  const [search, setSearch] = useState(false);
  const [showNote, setShowNote] = useState(!!original?.note);
  const [note, setNote] = useState(original?.note ?? "");
  const [photo, setPhoto] = useState<SelectedPhoto>({});
  const [message, setMessage] = useState("");
  const problem = dateError ?? message;
  const saving = useRef(false);

  function details(): { body: MealRequest; label: string } {
    if (mode === "manual") {
      // Máy chủ cần tên món; có ảnh thì khách không phải gõ thêm.
      const pictured = !!photo.source || (!photo.removed && (!!original?.photoId || !!(pending && queue.photo(pending))));
      const eaten = description.trim() || (pictured ? "Món trong ảnh" : "");
      if (!name.trim() || !eaten) throw new ApiError("Hãy nhập tên bữa ăn và món đã ăn.");
      return {
        label: name.trim(),
        body: { mode, mealName: name.trim(), description: eaten, status: "eaten" },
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
    <Modal onRequestClose={close} animationType={reduced ? "none" : "slide"}>
      <Page edge>
        <PhotoPicker camera={camera} photo={photo} change={setPhoto} close={close}
          local={pending ? queue.photo(pending) : undefined} storedId={original?.photoId ?? undefined} />
        <Sheet one style={{ gap: 20 }}>
          <Text style={[type.screen, { fontSize: 30, lineHeight: 40, color: c.text }]} accessibilityRole="header">
            {original ? "Sửa bữa ăn" : "Ghi bữa ăn"}
          </Text>
          {mode === "manual" && (
            <View style={[styles.section, { marginBottom: -4 }]}>
              <Text style={type.heading}>Bữa nào?</Text>
              <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Chọn nhanh tên bữa">
                {["Sáng", "Trưa", "Tối", "Bữa phụ"].map((text, index) => {
                  const label = index === 3 ? text : "Bữa " + text.toLowerCase();
                  return <Chip key={text} soft label={text} accessibilityLabel={label}
                    selected={name === label} onPress={() => setName(label)} />;
                })}
              </View>
            </View>
          )}
          <View style={styles.section}>
            <Text style={type.heading}>Món đã ăn</Text>
            {!original && !planned && (
              <Segments label="Cách ghi bữa ăn" options={modes.filter(([key]) => key !== "follow_plan" || available.length > 0)}
                value={mode} onChange={value => { setMode(value); setMessage(""); }} />
            )}
            {mode === "manual" && (
              <Field label="Món đã ăn" hideLabel value={description} onChangeText={setDescription} multiline maxLength={240}
                containerStyle={{ marginTop: -4 }} style={{ lineHeight: 24, minHeight: 100, paddingVertical: 14 }}
                placeholder="Ví dụ, cơm gạo lứt, cá và rau luộc" />
            )}
            {mode === "recipe" && (recipe ? (
              <>
                <Text style={type.label}>{recipe.label}</Text>
                <Action label="Đổi công thức" onPress={() => setRecipe(undefined)} />
              </>
            ) : <CatalogPicker kind="recipes" onSelect={setRecipe} />)}
            {mode === "follow_plan" && (
              <>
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
                {meal && status !== "skipped" && <Text style={type.small}>
                  Theo thực đơn: {amount(meal.totals.calories)} kcal
                </Text>}
              </>
            )}
          </View>
          <View style={{ gap: 4, marginBottom: -8 }}>
            <View style={[styles.options, { alignItems: "center", justifyContent: "space-between" }]}>
              {mode === "manual" && <Text style={type.label}>Tên bữa ăn</Text>}
              <Text style={type.small}>{fullDate.format(new Date(dateKey + "T12:00:00+07:00"))}</Text>
            </View>
            {mode === "manual" && <Field label="Tên bữa ăn" hideLabel value={name}
              onChangeText={setName} maxLength={80} placeholder="Ví dụ, Bữa trưa" />}
            <View style={[styles.options, { justifyContent: "space-between" }]}>
              {mode === "manual" && <Action tone="link" small label={search ? "Đóng danh sách" : "Thêm thực phẩm"}
                accessibilityLabel={search ? "Đóng danh sách" : "Thêm từ danh sách thực phẩm"}
                onPress={() => setSearch(!search)} />}
              <Action tone="link" small label={showNote ? "Ẩn ghi chú" : note ? "Xem ghi chú" : "Thêm ghi chú"}
                onPress={() => setShowNote(!showNote)} />
            </View>
            {mode === "manual" && search && <CatalogPicker kind="foods" onSelect={item => {
                const text = [description.trim(), item.label].filter(Boolean).join(", ");
              if (text.length > 240) return setMessage("Mô tả món ăn tối đa 240 ký tự.");
              setDescription(text);
              setSearch(false);
              setMessage("");
            }} />}
            {showNote && <Field label="Ghi chú" value={note} maxLength={240} multiline onChangeText={setNote}
              placeholder="Thêm thông tin nếu cần" />}
          </View>
          {problem ? <Notice>{problem}</Notice> : null}
          <Action big label="Lưu bữa ăn" onPress={save} tone="primary" disabled={photo.picking || !!dateError} />
        </Sheet>
      </Page>
    </Modal>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  options: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
});
