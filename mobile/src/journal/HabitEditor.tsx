import type { DailyHabit, HabitCreateRequest } from "@htcoaching/contracts";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useKept } from "../coach/formWork";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { Chip, Input, Toggle } from "../ui/Inputs";
import { Text } from "../ui/Text";

const categories = [
  ["recovery", "Phục hồi"], ["nutrition", "Dinh dưỡng"], ["movement", "Vận động"],
  ["mindset", "Tinh thần"], ["other", "Khác"],
] as const;
const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export type Definition = Omit<HabitCreateRequest, "requestId">;
type Props = {
  habit?: DailyHabit;
  dateKey: string;
  self: boolean;
  disabled: boolean;
  busy: boolean;
  save: (input: Definition) => void;
  reset: () => void;
  cancel: () => void;
  /** HLV giao thói quen thì đổi tên, thêm phần chọn tuần và chỉ khóa nút lưu khi mất mạng. */
  heading?: string;
  action?: string;
  blocked?: boolean;
  children?: ReactNode;
};

export function HabitEditor({
  habit, dateKey, self, disabled, busy, save, reset, cancel, heading = habit ? "Sửa thói quen" : "Thói quen mới",
  action = habit ? "Cập nhật thói quen" : "Tạo thói quen", blocked, children,
}: Props) {
  const [title, setTitle] = useKept("title", habit?.title ?? "");
  const [description, setDescription] = useKept("description", habit?.description ?? "");
  const [category, setCategory] = useKept<Definition["category"]>("category", habit?.category ?? "recovery");
  const [shared, setShared] = useKept("shared", habit?.visibility === "shared");
  const [selected, setSelected] = useKept("days", habit?.schedule.daysOfWeek ?? days.map((_, index) => index));
  function toggle(index: number) {
    reset();
    setSelected(current => current.includes(index) ? current.filter(day => day !== index) : [...current, index].sort());
  }
  function submit() {
    save({
      title: title.trim(), description: description.trim(), category,
      visibility: !self && shared ? "shared" : "private",
      schedule: {
        daysOfWeek: selected, startDateKey: habit?.schedule.startDateKey ?? dateKey,
        endDateKey: habit?.schedule.endDateKey ?? null,
      },
    });
  }
  return (
    <>
      <Text style={type.title} accessibilityRole="header">{heading}</Text>
      <Input label="Tên thói quen" value={title} maxLength={100} editable={!disabled}
        placeholder="Ví dụ: đi bộ sau bữa tối" onChangeText={value => { reset(); setTitle(value); }} />
      <Input label="Mô tả" value={description} maxLength={500} editable={!disabled} multiline
        onChangeText={value => { reset(); setDescription(value); }} />
      <View style={styles.group}>
        <Text style={type.label}>Nhóm thói quen</Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Nhóm thói quen">
          {categories.map(([key, label]) => (
            <Chip key={key} soft label={label} selected={key === category} disabled={disabled}
              onPress={() => { reset(); setCategory(key); }} />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text style={type.label}>Ngày thực hiện</Text>
        <View style={styles.chips}>
          {days.map((label, index) => (
            <Chip key={label} soft multiple label={label} selected={selected.includes(index)} style={styles.day}
              disabled={disabled} onPress={() => toggle(index)} />
          ))}
        </View>
      </View>
      {children}
      {!self && (
        <View style={styles.share}>
          <Text style={[type.label, { flex: 1 }]}>Chia sẻ thói quen này với HLV</Text>
          <Toggle accessibilityLabel="Chia sẻ thói quen này với HLV" value={shared} disabled={disabled}
            onValueChange={value => { reset(); setShared(value); }} />
        </View>
      )}
      {(!title.trim() || !selected.length) && <Text style={type.small}>Nhập tên thói quen và chọn ít nhất một ngày.</Text>}
      <Action big label={action} tone="primary" busy={busy}
        disabled={disabled || blocked || !title.trim() || !selected.length} onPress={submit} />
      <Action label="Hủy" onPress={cancel} disabled={busy} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  day: { minWidth: 56, paddingHorizontal: 8 },
  share: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
});
