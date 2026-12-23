import { randomUUID } from "expo-crypto";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import Plus from "lucide-react-native/icons/plus";
import Trash from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Chip, Input } from "../ui/Inputs";
import { BottomSheet, IconButton, ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { sectionLabel } from "../workouts/labels";
import { entryDetails, entrySections, newEntry, type EntrySection, type PlanEntry } from "../workouts/planner";
import { WorkoutEntryEditor } from "../workouts/WorkoutEntryEditor";
import { ConfirmSheet } from "./ConfirmSheet";
import { KeptForm, useKeptForm } from "./formWork";
import { newSection, planSections, type DraftExercise, type DraftSection } from "./planWork";
import { SheetTitle } from "./SheetTitle";

const known = (name: string) => entrySections.find(item => item.key === name.toUpperCase());

// Giáo án có thể có hai phần trùng tên, nên ô chọn phần dùng mã riêng. HLV luôn ghi được lần lặp và nhịp, như trên web.
const choices = (sections: DraftSection[]): EntrySection[] => sections.map(({ key, name }) =>
  ({ key, label: sectionLabel(name), hint: known(name)?.hint ?? "", timed: false }));

/** Khởi động và thả lỏng thường tính theo thời gian, nên không điền sẵn số hiệp và lần. */
function blank({ key, name }: DraftSection): PlanEntry {
  return { ...newEntry(), section: key, ...(known(name)?.timed && { sets: "", reps: "" }) };
}

function SectionSheet({ section, save, remove, close }: {
  section?: DraftSection; save: (name: string) => void; remove?: () => void; close: () => void;
}) {
  const c = useTheme();
  const [name, setName] = useState(section ? sectionLabel(section.name) : "");
  return (
    <BottomSheet label={section ? "Sửa phần" : "Thêm phần"} close={close} backdropColor={c.shade}>
      <SheetTitle title={section ? "Sửa phần này" : "Thêm phần mới"} closeLabel="Đóng" onClose={close} />
      <View style={styles.choices}>
        {planSections.map(item => {
          const label = sectionLabel(item.name);
          return <Chip key={item.name} soft label={label} selected={name === label} onPress={() => setName(label)} />;
        })}
      </View>
      <Input label="Tên phần" value={name} maxLength={100} placeholder="Chọn ở trên hoặc tự đặt tên" onChangeText={setName} />
      <Action big tone="primary" label={section ? "Lưu tên phần" : "Thêm phần"} disabled={!name.trim()} onPress={() => save(name)} />
      {remove && <Action big tone="danger" label="Xóa phần này" onPress={remove} />}
    </BottomSheet>
  );
}

type Panel =
  | { kind: "section"; section?: DraftSection }
  | { kind: "removeExercise"; section: DraftSection; exercise: DraftExercise } | { kind: "removeSection"; section: DraftSection };

export function PlanSections({ sections, change, disabled }: {
  sections: DraftSection[]; change: (sections: DraftSection[]) => void; disabled: boolean;
}) {
  const c = useTheme();
  const [panel, setPanel] = useState<Panel>();
  const { opened: editing, open: edit, close: closeEntry } = useKeptForm("planExercise");
  const close = () => setPanel(undefined);

  function update(next: DraftSection[]) {
    change(next);
    close();
  }
  function saveEntry({ id, section: target, name, sets, reps, tempo, duration, tips }: PlanEntry) {
    const exercise = { key: id || randomUUID(), name, sets, reps, tempo, duration, coachingTips: tips };
    closeEntry();
    change(sections.map(section => {
      const inside = section.exercises.some(item => item.key === id);
      if (section.key !== target) return inside ? { ...section, exercises: section.exercises.filter(item => item.key !== id) } : section;
      return { ...section, exercises: inside ? section.exercises.map(item => item.key === id ? exercise : item)
        : [...section.exercises, exercise] };
    }));
  }
  function saveSection(text: string, section?: DraftSection) {
    const next = newSection(text);
    if (!section) return update([...sections, next]);
    if (text.trim() === sectionLabel(section.name)) return close();
    update(sections.map(item => item.key === section.key ? { ...item, name: next.name, icon: next.icon } : item));
  }

  return (
    <View style={{ gap: 24 }}>
      {sections.map(section => {
        const label = sectionLabel(section.name);
        return (
          <View key={section.key} style={{ gap: 4 }}>
            <View style={styles.title}>
              <Text style={[type.heading, { flex: 1, color: c.text }]} accessibilityRole="header">{label}</Text>
              <IconButton label={"Sửa phần " + label} disabled={disabled} style={{ backgroundColor: "transparent" }}
                onPress={() => setPanel({ kind: "section", section })}>
                <Ellipsis size={22} color={c.secondary} />
              </IconButton>
            </View>
            {section.exercises.map((exercise, index) => (
              <View key={exercise.key} style={[styles.row, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <ListRow flat title={exercise.name} hint={entryDetails(exercise) || undefined} label={"Sửa " + exercise.name}
                    disabled={disabled} trailing={<></>} onPress={() => edit({ entry: {
                      ...exercise, id: exercise.key, group: "", section: section.key, tips: exercise.coachingTips,
                    } })}>
                    {!!exercise.coachingTips && <Text style={type.small}>{exercise.coachingTips}</Text>}
                  </ListRow>
                </View>
                <IconButton soft label={"Xóa " + exercise.name} disabled={disabled}
                  onPress={() => setPanel({ kind: "removeExercise", section, exercise })}>
                  <Trash size={20} color={c.text} />
                </IconButton>
              </View>
            ))}
            <Action label="Thêm bài" accessibilityLabel={"Thêm bài vào " + label} disabled={disabled} style={{ marginTop: 4 }}
              icon={<Plus size={18} color={disabled ? c.secondary : c.text} />} onPress={() => edit({ entry: blank(section) })} />
          </View>
        );
      })}
      {sections.length < 20 && (
        <Action label="Thêm phần" tone="link" disabled={disabled} icon={<Plus size={18} color={c.primary} />}
          onPress={() => setPanel({ kind: "section" })} />
      )}
      {editing && (
        <KeptForm name="planExercise">
          <WorkoutEntryEditor key={editing.entry.id} initial={editing.entry} sections={choices(sections)} onSave={saveEntry} onClose={closeEntry} />
        </KeptForm>
      )}
      {panel?.kind === "section" && (
        <SectionSheet section={panel.section} close={close} save={name => saveSection(name, panel.section)}
          remove={panel.section && sections.length > 1 ? () => setPanel({ kind: "removeSection", section: panel.section! }) : undefined} />
      )}
      {panel?.kind === "removeExercise" && (
        <ConfirmSheet title={"Xóa " + panel.exercise.name + " khỏi giáo án?"} confirm="Xóa bài" cancel="Giữ lại" danger close={close}
          onConfirm={() => update(sections.map(section => section.key !== panel.section.key ? section
            : { ...section, exercises: section.exercises.filter(item => item.key !== panel.exercise.key) }))} />
      )}
      {panel?.kind === "removeSection" && (
        <ConfirmSheet title={"Xóa phần " + sectionLabel(panel.section.name) + "?"} confirm="Xóa phần" cancel="Giữ lại" danger close={close}
          text={panel.section.exercises.length ? panel.section.exercises.length + " bài trong phần này cũng bị bỏ." : undefined}
          onConfirm={() => update(sections.filter(section => section.key !== panel.section.key))} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
});
