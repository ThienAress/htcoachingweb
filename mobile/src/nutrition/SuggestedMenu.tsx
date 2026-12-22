import type { MealSettings, MealSuggestionRequest, MealTotals } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Choice } from "../meals/fields";
import { Totals } from "../meals/MealList";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { FoodPicker } from "./FoodPicker";
import { MacroFields } from "./MacroFields";
import { SaveDraft } from "./SaveDraft";
import { asText, macros, manualTarget } from "./targets";

type Props = {
  initial?: MealTotals; reviewedAt: string; remaining: number | null;
  offline: boolean; canSave: boolean; locked: boolean; onLock: (locked: boolean) => void;
};

export function SuggestedMenu({ initial, reviewedAt, remaining, offline, canSave, locked, onLock }: Props) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [form, setForm] = useState(initial ? asText(initial) : macros);
  const [mealCount, setMealCount] = useState(3);
  const [choosing, setChoosing] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const running = useRef(false);
  const queryKey = ["meal-settings", profile.id];
  const suggestion = useMutation({
    mutationFn: (body: MealSuggestionRequest) => session.nutrition.suggest(body),
    onSuccess: data => {
      cache.setQueryData<MealSettings>(queryKey, previous =>
        previous?.preferences.reviewedAt === reviewedAt ? { ...previous, usage: data.usage } : previous);
    },
    onError: () => { void cache.invalidateQueries({ queryKey }); },
    onSettled: () => {
      running.current = false;
      onLock(false);
      setConfirm(false);
    },
  });
  const target = initial && JSON.stringify(asText(initial)) === JSON.stringify(form) ? initial : manualTarget(form);
  const busy = locked || confirm || suggestion.isPending;
  function generate() {
    if (running.current || !target || offline || remaining === 0) return;
    running.current = true;
    onLock(true);
    suggestion.mutate({ target, reviewedAt, mealCount, remaining, ...(favorites.length && { foodIds: favorites }) });
  }
  const generated = suggestion.data;
  const canSuggest = !!target && remaining !== 0 && (!favorites.length || favorites.length >= 3);
  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading}>Mục tiêu cả ngày</Text>
        <MacroFields form={form} onChange={setForm} disabled={busy} />
        {target ? <Totals value={target} /> : <Text style={type.small}>Tính TDEE hoặc nhập lượng dinh dưỡng mỗi ngày.</Text>}
        <Action label="Tính TDEE" disabled={busy} onPress={() => router.push("/tdee")} />
        <Text style={type.label}>Số bữa trong ngày</Text>
        <View style={layout.row}>
          {[3, 4, 5, 6].map(value => <Choice key={value} label={value + " bữa"} selected={mealCount === value}
            onPress={() => setMealCount(value)} disabled={busy} />)}
        </View>
        <Action label={choosing ? "Đóng lựa chọn" : "Chọn thực phẩm yêu thích"} disabled={busy}
          onPress={() => setChoosing(!choosing)} />
        {!!favorites.length && (
          <>
            <Text style={type.small}>Đã chọn {favorites.length} món. Cần đủ nguồn đạm, tinh bột và chất béo.</Text>
            <Action label="Bỏ chọn tất cả" disabled={busy} onPress={() => setFavorites([])} />
          </>
        )}
        {choosing && <FoodPicker reviewedAt={reviewedAt} selected={favorites} multiple disabled={busy || offline}
          onPick={({ id }) => setFavorites(favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id])} />}
        {remaining === 0 ? <Notice>Bạn đã dùng hết lượt gợi ý. Bạn vẫn có thể tự chọn món.</Notice> :
          remaining !== null && <Text style={type.small}>Còn {remaining} lượt gợi ý.</Text>}
        {suggestion.error && <Notice>{userMessage(suggestion.error)}</Notice>}
        {confirm ? (
          <>
            <Text style={type.body}>{remaining === null ? "Thay bản nháp bằng thực đơn mới?" : "Dùng một lượt để tạo thực đơn mới?"}</Text>
            <View style={layout.row}>
              <Action label="Hủy" disabled={suggestion.isPending} onPress={() => setConfirm(false)} />
              <Action label="Xác nhận tạo" tone="primary" busy={suggestion.isPending}
                disabled={!canSuggest || offline} onPress={generate} />
            </View>
          </>
        ) : (
          <Action label={suggestion.error ? "Thử lại" : generated ? "Tạo lại" : "Gợi ý thực đơn"} tone="primary"
            disabled={!canSuggest || offline || busy}
            onPress={() => remaining !== null || generated ? setConfirm(true) : generate()} />
        )}
      </View>
      {generated && (
        <>
          <Text style={type.heading} accessibilityRole="header">Thực đơn gợi ý</Text>
          <Totals value={generated.totals} />
          {generated.meals.map(meal => (
            <View key={meal.key} style={layout.card}>
              <Text style={type.label}>{meal.name}</Text>
              {meal.foods.map(food => <Text style={type.body} key={food.foodId}>{food.label} · {food.amountGrams} g</Text>)}
              <Totals value={meal.totals} />
            </View>
          ))}
          <SaveDraft reviewedAt={reviewedAt} canSave={canSave} offline={offline || confirm} target={suggestion.variables.target}
            onLock={onLock} meals={generated.meals.map(({ key, name, type, foods }) => ({
              key, name, type, foods: foods.map(({ foodId, amountGrams }) => ({ foodId, amountGrams })),
            }))} />
        </>
      )}
    </>
  );
}
