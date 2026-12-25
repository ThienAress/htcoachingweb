import { mealPreferencesRequest, type MealPreferences, type MealSettings } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Chip, Input } from "../ui/Inputs";
import { ConfirmBox } from "./ConfirmBox";
import { Text } from "../ui/Text";
import { Problem } from "../ui/Notice";

const statusLabels = { none_known: "Chưa biết dị ứng nào", declared: "Có dị ứng", unsure: "Chưa chắc" };
const labels = {
  milk: "Sữa", egg: "Trứng", fish: "Cá", crustacean_shellfish: "Giáp xác", tree_nut: "Hạt cây",
  peanut: "Đậu phộng", wheat: "Lúa mì", soy: "Đậu nành", sesame: "Mè",
};
const money = (value: number) => value.toLocaleString("vi-VN");
type Props = {
  initial: MealSettings["preferences"];
  disabled: boolean;
  onClose: () => void;
};

export function PreferenceSummary({ value }: { value: Props["initial"] }) {
  const exclusions = [...value.allergens.map(key => labels[key]), value.otherAllergenText].filter(Boolean);
  return (
    <View>
      <Text style={type.label}>Điều kiện ăn</Text>
      <Text style={type.small}>{value.allergyStatus ? statusLabels[value.allergyStatus] : "Chưa xác nhận dị ứng."}</Text>
      {!!exclusions.length && <Text style={type.small}>Loại trừ: {exclusions.join(", ")}</Text>}
      {!!value.budgetVndPerDay && (
        <Text style={type.small}>Tiền ăn mỗi ngày: {money(value.budgetVndPerDay)} đồng</Text>
      )}
    </View>
  );
}

export function Preferences({ initial, disabled, onClose }: Props) {
  const { profile, session } = useMember();
  const c = useTheme();
  const cache = useQueryClient();
  const [status, setStatus] = useState(initial.allergyStatus);
  const [selected, setSelected] = useState(initial.allergens);
  const [other, setOther] = useState(initial.otherAllergenText);
  const [budget, setBudget] = useState(String(initial.budgetVndPerDay ?? ""));
  const [confirm, setConfirm] = useState<"save" | "clear">();
  const update = useMutation({
    mutationFn: (input: MealPreferences | null) => input ? session.nutrition.update(input) : session.nutrition.clear(),
    onSuccess: data => {
      cache.setQueryData(["meal-settings", profile.id], data);
      cache.removeQueries({ queryKey: ["builder-foods", profile.id] });
      onClose();
    },
  });
  const parsed = mealPreferencesRequest.safeParse({
    allergyStatus: status, allergens: status === "declared" ? selected : [],
    otherAllergenText: status === "declared" ? other.trim() : "",
    budgetVndPerDay: budget ? Number(budget) : null,
  });
  const budgetWrong = !parsed.success && parsed.error.issues.some(issue => issue.path[0] === "budgetVndPerDay");
  const locked = !!confirm || update.isPending;
  return (
    <View style={{ gap: 24 }}>
      <View style={styles.group}>
        <Text style={type.label} accessibilityRole="header">Bạn có dị ứng thực phẩm không?</Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Tình trạng dị ứng">
          {(Object.keys(statusLabels) as (keyof typeof statusLabels)[]).map(key => (
            <Chip key={key} soft label={statusLabels[key]} selected={status === key} disabled={locked}
              onPress={() => setStatus(key)} />
          ))}
        </View>
      </View>
      {status === "declared" && (
        <>
          <View style={styles.group}>
            <Text style={type.label}>Bỏ những món có</Text>
            <View style={styles.chips}>
              {(Object.keys(labels) as (keyof typeof labels)[]).map(key => (
                <Chip key={key} soft multiple label={labels[key]} selected={selected.includes(key)} disabled={locked}
                  onPress={() => setSelected(selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key])} />
              ))}
            </View>
          </View>
          <Input label="Món khác cần tránh" value={other} onChangeText={setOther} maxLength={120}
            editable={!locked} placeholder="Ví dụ: xoài, mật ong" containerStyle={styles.group} />
        </>
      )}
      <View style={styles.group}>
        <Text style={type.label}>Tiền ăn mỗi ngày <Text style={type.small}>không bắt buộc</Text></Text>
        <Input hideLabel label="Tiền ăn mỗi ngày (đồng)" keyboardType="number-pad" editable={!locked} maxLength={9}
          value={budget && money(Number(budget))} onChangeText={text => setBudget(text.replace(/\D/g, "").slice(0, 7))}
          placeholder="Từ 30.000 đến 2.000.000" trailing={<Text style={[type.body, { color: c.secondary }]}>đồng</Text>} />
      </View>
      <View style={[styles.warning, { backgroundColor: c.warningBg }]}>
        <TriangleAlert size={22} color={c.warning} />
        <Text style={[type.body, { flex: 1 }]}>{status === "unsure"
          ? "Bạn chưa soạn được thực đơn cho tới khi xác nhận tình trạng dị ứng."
          : "Luôn đọc nhãn trước khi ăn nếu bạn bị dị ứng nặng."}</Text>
      </View>
      {budgetWrong ? <Problem>Tiền ăn mỗi ngày từ 30.000 đến 2.000.000 đồng.</Problem> :
        status === "declared" && !parsed.success && (
          <Text style={type.small}>Chọn ít nhất một món cần bỏ, hoặc ghi món khác. Tối đa 8 món khác.</Text>
        )}
      {confirm ? (
        <ConfirmBox text={confirm === "save" ? "Lưu điều kiện ăn và bắt đầu lại bản nháp?" : "Xóa điều kiện ăn và bản nháp?"}
          error={update.error ? userMessage(update.error) : undefined} cancel="Quay lại chỉnh" busy={update.isPending}
          onCancel={() => setConfirm(undefined)}>
          <Action label={update.isError ? "Thử lại" : "Xác nhận"} tone={confirm === "save" ? "primary" : "danger"}
            disabled={disabled} busy={update.isPending}
            onPress={() => confirm === "clear" ? update.mutate(null) : parsed.success && update.mutate(parsed.data)} />
        </ConfirmBox>
      ) : (
        <View style={styles.group}>
          <Action big label={status === "unsure" ? "Lưu điều kiện" : "Lưu và soạn thực đơn"} tone="primary"
            disabled={disabled || !parsed.success} onPress={() => setConfirm("save")} />
          {!!initial.reviewedAt && (
            <View style={[styles.chips, { justifyContent: "space-between" }]}>
              <Action tone="link" label="Hủy chỉnh sửa" onPress={onClose} />
              <Action tone="link" label="Xóa điều kiện" disabled={disabled} onPress={() => setConfirm("clear")} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, rowGap: 4 },
  warning: { flexDirection: "row", gap: 12, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16 },
});
