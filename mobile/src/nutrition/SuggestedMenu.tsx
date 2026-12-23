import type { MealSettings, MealSuggestionRequest, MealTotals, SavedPlan } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { font, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Chip } from "../ui/Inputs";
import { amount, EnergyCard } from "../ui/Nutrition";
import { ConfirmBox } from "./ConfirmBox";
import { FoodPicker } from "./FoodPicker";
import { MacroFields } from "./MacroFields";
import { PlanMeals } from "./PlanMeals";
import { SaveDraft } from "./SaveDraft";
import { asText, macros, macroText, manualTarget } from "./targets";
import { Text } from "../ui/Text";

type Props = {
  initial?: MealTotals; replacing?: SavedPlan; reviewedAt: string; remaining: number | null;
  offline: boolean; canSave: boolean; locked: boolean; onLock: (locked: boolean) => void;
};

export function SuggestedMenu({ initial, replacing, reviewedAt, remaining, offline, canSave, locked, onLock }: Props) {
  const { session, profile } = useMember();
  const c = useTheme();
  const cache = useQueryClient();
  const [form, setForm] = useState(initial ? asText(initial) : macros);
  const [changing, setChanging] = useState(!initial);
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
  const start = () => remaining !== null || generated ? setConfirm(true) : generate();
  return (
    <>
      <View style={{ gap: 12 }}>
        <View style={styles.between}>
          <View style={{ flexShrink: 1 }}>
            <Text style={type.small}>Mục tiêu cả ngày</Text>
            <Text style={[styles.goal, { color: target ? c.text : c.secondary }]}>
              {target ? amount(target.calories) + " kcal" : "Chưa có"}
            </Text>
          </View>
          {!!target && <Action small label={changing ? "Thu gọn" : "Đổi mục tiêu"} disabled={busy}
            onPress={() => setChanging(!changing)} />}
        </View>
        {!!target && !changing && <Text style={[type.small, { marginTop: -8 }]}>{macroText(target)}</Text>}
        {(changing || !target) && (
          <>
            {!target && <Text style={type.body}>Tính TDEE hoặc nhập lượng dinh dưỡng mỗi ngày.</Text>}
            <MacroFields form={form} onChange={setForm} disabled={busy} />
            <Action label="Tính TDEE" disabled={busy} onPress={() => router.push("/tdee")} />
          </>
        )}
      </View>
      <View style={{ gap: 8 }}>
        <Text style={type.label}>Số bữa trong ngày</Text>
        <View style={styles.counts} accessibilityRole="radiogroup" accessibilityLabel="Số bữa trong ngày">
          {[3, 4, 5, 6].map(value => <Chip key={value} soft label={String(value)} accessibilityLabel={value + " bữa"}
            selected={mealCount === value} onPress={() => setMealCount(value)} disabled={busy} style={styles.count} />)}
        </View>
      </View>
      <View style={{ gap: 8, marginVertical: -8 }}>
        <View style={[styles.between, { flexWrap: "wrap" }]}>
          <Action small tone="link" label={choosing ? "Đóng lựa chọn" : "Chọn thực phẩm yêu thích"} disabled={busy}
            onPress={() => setChoosing(!choosing)} />
          {!!favorites.length && <Action small tone="link" label="Bỏ chọn tất cả" disabled={busy}
            onPress={() => setFavorites([])} />}
        </View>
        {!!favorites.length && <Text style={type.small}>
          Đã chọn {favorites.length} món{favorites.length < 3 ? ", cần ít nhất 3 món" : ""}. Cần đủ nguồn đạm, tinh bột và chất béo.
        </Text>}
        {choosing && <FoodPicker reviewedAt={reviewedAt} selected={favorites} multiple disabled={busy || offline}
          onPick={({ id }) => setFavorites(favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id])} />}
      </View>
      {suggestion.error && <Notice>{userMessage(suggestion.error)}</Notice>}
      {generated && (
        <View style={styles.between}>
          <Text style={[type.title, { flexShrink: 1 }]} accessibilityRole="header">Thực đơn gợi ý</Text>
          <Action small label="Tạo lại" icon={<RotateCcw size={18} color={canSuggest && !offline && !busy ? c.text : c.secondary} />}
            disabled={!canSuggest || offline || busy} onPress={start} />
        </View>
      )}
      {confirm ? (
        <ConfirmBox text={remaining === null ? "Thay bản nháp bằng thực đơn mới?" : "Dùng một lượt để tạo thực đơn mới?"}
          cancel="Hủy" busy={suggestion.isPending} onCancel={() => setConfirm(false)}>
          <Action label="Xác nhận tạo" tone="primary" busy={suggestion.isPending}
            disabled={!canSuggest || offline} onPress={generate} />
        </ConfirmBox>
      ) : !generated && (
        <Action big label={suggestion.error ? "Thử lại" : "Gợi ý thực đơn"} tone="primary" busy={suggestion.isPending}
          disabled={!canSuggest || offline || busy} onPress={start} />
      )}
      {generated && (
        <>
          <View style={{ marginTop: -20 }}><PlanMeals meals={generated.meals} /></View>
          <EnergyCard label="Tổng cả ngày" value={generated.totals} target={suggestion.variables.target.calories} />
          <SaveDraft replacing={replacing} reviewedAt={reviewedAt} canSave={canSave} offline={offline || confirm} target={suggestion.variables.target}
            onLock={onLock} meals={generated.meals.map(({ key, name, type, foods }) => ({
              key, name, type, foods: foods.map(({ foodId, amountGrams }) => ({ foodId, amountGrams })),
            }))} />
        </>
      )}
      {remaining !== null && <Text style={[type.small, { textAlign: "center", marginTop: -8 }]}>
        {remaining === 0 ? "Bạn đã dùng hết lượt gợi ý. Bạn vẫn có thể tự chọn món." : "Còn " + remaining + " lượt gợi ý"}
      </Text>}
    </>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  goal: { fontFamily: font.display, fontSize: 24, lineHeight: 32 },
  counts: { flexDirection: "row", gap: 8 },
  count: { flex: 1, borderRadius: 13, paddingHorizontal: 4 },
});
