import { mealPreferencesRequest, type MealPreferences, type MealSettings } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";

const statusLabels = { none_known: "Chưa biết dị ứng nào", declared: "Có dị ứng", unsure: "Chưa chắc" };
const labels = {
  milk: "Sữa", egg: "Trứng", fish: "Cá", crustacean_shellfish: "Giáp xác", tree_nut: "Hạt cây",
  peanut: "Đậu phộng", wheat: "Lúa mì", soy: "Đậu nành", sesame: "Mè",
};
type Props = {
  initial: MealSettings["preferences"];
  disabled: boolean;
  onClose: () => void;
};

export function PreferenceSummary({ value }: { value: Props["initial"] }) {
  const exclusions = [...value.allergens.map(key => labels[key]), value.otherAllergenText].filter(Boolean);
  return (
    <View style={layout.stack}>
      <Text style={type.heading}>Điều kiện ăn</Text>
      <Text style={type.body}>{value.allergyStatus ? statusLabels[value.allergyStatus] : "Chưa xác nhận dị ứng."}</Text>
      {!!exclusions.length && <Text style={type.small}>Loại trừ · {exclusions.join(", ")}</Text>}
      {!!value.budgetVndPerDay && (
        <Text style={type.small}>Ngân sách tham khảo · {value.budgetVndPerDay.toLocaleString("vi-VN")} đ/ngày</Text>
      )}
    </View>
  );
}

export function Preferences({ initial, disabled, onClose }: Props) {
  const { profile, session } = useMember();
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
  const locked = !!confirm || update.isPending;
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Xác nhận dị ứng</Text>
      <Text style={type.small}>Điều kiện này được lưu cho tài khoản của bạn và dùng chung với web. Hãy kiểm tra nhãn trước khi ăn.</Text>
      {(Object.keys(statusLabels) as (keyof typeof statusLabels)[]).map(key => (
        <Choice key={key} label={statusLabels[key]} selected={status === key} disabled={locked} onPress={() => setStatus(key)} />
      ))}
      {status === "declared" && (
        <>
          <Text style={type.label}>Nhóm cần loại trừ</Text>
          <View style={layout.row}>
            {(Object.keys(labels) as (keyof typeof labels)[]).map(key => (
              <Choice key={key} pair multiple label={labels[key]} selected={selected.includes(key)} disabled={locked}
                onPress={() => setSelected(selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key])} />
            ))}
          </View>
          <Field label="Khác (tối đa 8 thực phẩm)" value={other} onChangeText={setOther} maxLength={120}
            editable={!locked} placeholder="Ví dụ bò, gà" />
        </>
      )}
      <Field label="Ngân sách tham khảo mỗi ngày (đồng)" keyboardType="number-pad" editable={!locked}
        maxLength={7} value={budget} onChangeText={setBudget} placeholder="Tùy chọn, từ 30.000 đến 2.000.000" />
      {status === "unsure" && <Notice>Việc tạo thực đơn sẽ tạm khóa đến khi bạn xác nhận tình trạng dị ứng.</Notice>}
      {status && !parsed.success && <Notice>Hãy kiểm tra lại nhóm dị ứng và ngân sách.</Notice>}
      {update.error && <Notice>{userMessage(update.error)}</Notice>}
      {confirm ? (
        <>
          <Text style={type.body}>{confirm === "save" ? "Lưu điều kiện ăn và bắt đầu lại bản nháp?" : "Xóa điều kiện ăn và bản nháp?"}</Text>
          <View style={layout.row}>
            <Action label="Quay lại chỉnh" disabled={update.isPending} onPress={() => setConfirm(undefined)} />
            <Action label={update.isError ? "Thử lại" : "Xác nhận"} tone={confirm === "save" ? "primary" : "danger"}
              disabled={disabled} busy={update.isPending}
              onPress={() => confirm === "clear" ? update.mutate(null) : parsed.success && update.mutate(parsed.data)} />
          </View>
        </>
      ) : (
        <View style={layout.row}>
          <Action label="Lưu điều kiện" tone="primary" disabled={disabled || !parsed.success} onPress={() => setConfirm("save")} />
          {!!initial.reviewedAt && <Action label="Hủy chỉnh sửa" onPress={onClose} />}
          {!!initial.reviewedAt && <Action label="Xóa điều kiện" disabled={disabled} onPress={() => setConfirm("clear")} />}
        </View>
      )}
    </View>
  );
}
