import type { DailyHabit, HabitCreateRequest } from "@htcoaching/contracts";
import { useState } from "react";
import { Text, View } from "react-native";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";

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
};

export function HabitEditor({ habit, dateKey, self, disabled, busy, save, reset, cancel }: Props) {
  const [title, setTitle] = useState(habit?.title ?? "");
  const [description, setDescription] = useState(habit?.description ?? "");
  const [category, setCategory] = useState<Definition["category"]>(habit?.category ?? "recovery");
  const [shared, setShared] = useState(habit?.visibility === "shared");
  const [selected, setSelected] = useState(habit?.schedule.daysOfWeek ?? days.map((_, index) => index));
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
    <View style={layout.stack}>
      <Field label="Tên thói quen" value={title} maxLength={100} editable={!disabled}
        onChangeText={value => { reset(); setTitle(value); }} />
      <Field label="Mô tả" value={description} maxLength={500} editable={!disabled} multiline
        onChangeText={value => { reset(); setDescription(value); }} />
      <Text style={type.label}>Nhóm thói quen</Text>
      <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Nhóm thói quen">
        {categories.map(([key, label]) => (
          <Choice key={key} label={label} selected={key === category} pair disabled={disabled}
            onPress={() => { reset(); setCategory(key); }} />
        ))}
      </View>
      <Text style={type.label}>Ngày thực hiện</Text>
      <View style={layout.row}>
        {days.map((label, index) => (
          <Choice key={label} multiple label={label} selected={selected.includes(index)}
            disabled={disabled} onPress={() => toggle(index)} />
        ))}
      </View>
      {!self && (
        <View style={layout.row}>
          <Choice label="Chia sẻ thói quen này với HLV" selected={shared} multiple disabled={disabled}
            onPress={() => { reset(); setShared(!shared); }} />
        </View>
      )}
      {(!title.trim() || !selected.length) && <Text style={type.small}>Nhập tên thói quen và chọn ít nhất một ngày.</Text>}
      <Action label={habit ? "Cập nhật thói quen" : "Tạo thói quen"} tone="primary" busy={busy}
        disabled={disabled || !title.trim() || !selected.length} onPress={submit} />
      <Action label="Hủy" onPress={cancel} disabled={busy} />
    </View>
  );
}
