import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Minus from "lucide-react-native/icons/minus";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions,
} from "react-native";
import { useKept } from "../coach/formWork";
import { ConfirmBox } from "../nutrition/ConfirmBox";
import { font, size, type, useTheme } from "../theme";
import { Action, Page } from "../ui/controls";
import { Chip, Input } from "../ui/Inputs";
import { Header, IconButton, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useReducedMotion } from "../ui/useAccessibility";
import { EntryExercise, ExercisePicker } from "./EntryExercise";
import { muscleLabel } from "./labels";
import { entrySections, muscleGroups, sessionTitle, shortMuscle, type EntrySection, type PlanEntry } from "./planner";

type CounterProps = {
  compact: boolean;
  maxLength: number;
  unit: "hiệp" | "lần";
  value: string;
  change: (value: string) => void;
};

// Vẫn cho phép gõ khoảng như 8–12. Chỉ cộng trừ khi số hiệp hoặc lần là số nguyên.
export function EntryCounter({ unit, value, change, compact, maxLength }: CounterProps) {
  const c = useTheme();
  const amount = Number(value);
  const adjustable = /^\d*$/.test(value.trim()) && Number.isSafeInteger(amount);
  const sets = unit === "hiệp";
  const label = sets ? "Số hiệp (Sets)" : "Số lần lặp (Reps)";
  return (
    <View style={[styles.counter, !sets && { borderColor: c.border, borderTopWidth: 1 }]}>
      <Text style={[type.label, { flexGrow: 1 }]}>{label}</Text>
      <View style={[styles.controls, (compact || value.length > 5) && { width: "100%" }]}>
        <IconButton soft label={"Bớt một " + unit} disabled={!adjustable || amount <= 1}
          onPress={() => change(String(amount - 1))}>
          <Minus color={c.text} size={20} />
        </IconButton>
        <TextInput style={[styles.count, { color: c.text }]} value={value} selectTextOnFocus
          accessibilityLabel={label} accessibilityLiveRegion="polite" onChangeText={change} maxLength={maxLength} />
        <IconButton soft label={"Thêm một " + unit} disabled={!adjustable || !Number.isSafeInteger(amount + 1)}
          onPress={() => change(String(amount + 1))}>
          <Plus color={c.text} size={20} />
        </IconButton>
      </View>
    </View>
  );
}

function SessionName({ value, groups, change, compact }: {
  value: string; groups: string[]; change: (name: string) => void; compact: boolean;
}) {
  const c = useTheme();
  const [height, setHeight] = useState(48);
  const { width } = useWindowDimensions();
  const selected = value.split(" + ");
  const other = groups.filter(group => group !== value && !muscleGroups.includes(group));
  function toggle(muscle: string) {
    const next = muscleGroups.filter(item => item === muscle ? !selected.includes(item) : selected.includes(item));
    change(next.join(" + "));
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.groupTitle, compact && styles.stacked]}>
        <Text style={type.label}>Buổi tập</Text>
        <View style={compact ? { width: "100%" } : { flex: 1 }}>
          <TextInput value={value} onChangeText={change} maxLength={80} multiline numberOfLines={1} scrollEnabled={false}
            onContentSizeChange={event => setHeight(event.nativeEvent.contentSize.height)} accessibilityLabel="Tên buổi tập"
            accessibilityHint="Chọn một hay nhiều nhóm cơ hoặc tự đặt tên buổi tập"
            style={[type.small, styles.custom, { minHeight: Math.max(height, 48), color: c.secondary }]}
            placeholder={compact ? "Tên buổi tập" : "Chọn nhóm cơ hoặc đặt tên"} placeholderTextColor={c.secondary} />
          <View pointerEvents="none" style={styles.pencil}><Pencil color={c.secondary} size={15} /></View>
        </View>
      </View>
      <View style={styles.choices}>
        {muscleGroups.map(group => (
          <Chip key={group} soft multiple accessibilityLabel={group} selected={selected.includes(group)}
            label={shortMuscle(group)}
            style={compact ? styles.pair : width >= 410 && styles.quarter} onPress={() => toggle(group)} />
        ))}
      </View>
      {!!other.length && (
        <View style={styles.choices}>
          {other.map(group => (
            <Chip key={group} label={sessionTitle(group)} soft selected={false} onPress={() => change(group)} />
          ))}
        </View>
      )}
    </View>
  );
}

const limits = { sets: 20, reps: 30, tempo: 30, duration: 40, tips: 500 };
const planLimits = { sets: 60, reps: 60, tempo: 60, duration: 60, tips: 1000 };

type Props = {
  initial: PlanEntry;
  /** Các buổi trong lịch tự tạo. Bỏ trống khi HLV soạn giáo án, vì cả giáo án là một buổi. */
  groups?: string[];
  sections?: EntrySection[];
  onSave: (entry: PlanEntry) => void;
  onClose: () => void;
};

export function WorkoutEntryEditor({ initial, groups, sections = entrySections, onSave, onClose }: Props) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [draft, setDraft] = useKept("draft", initial);
  const original = useRef(initial);
  const [picking, setPicking] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [timing, setTiming] = useKept("timing", !initial.muscle || !!initial.duration || !!initial.tempo);
  const [noteHeight, setNoteHeight] = useState(49);
  const { width, fontScale } = useWindowDimensions();
  const [labelHeight, setLabelHeight] = useState(22);
  const compact = Math.min(width, size.content) / Math.max(fontScale, labelHeight / 22) < 370;
  const submitting = useRef(false);
  const section = sections.find(item => item.key === draft.section) ?? sections[0]!;
  const max = groups ? limits : planLimits;
  const valid = !!draft.name.trim() && (!groups || !!draft.group.trim());
  const title = initial.id ? "Sửa bài tập" : "Thêm bài tập";
  const timingLabel = section.timed ? "Thời lượng" : "Nhịp độ (Tempo), thời lượng";
  const Arrow = timing ? ChevronUp : ChevronDown;

  function close() {
    if (picking) setPicking(false);
    else if (discard) setDiscard(false);
    else if (draft !== original.current) setDiscard(true);
    else onClose();
  }
  function save() {
    if (submitting.current || !valid) return;
    submitting.current = true;
    onSave({
      ...draft, group: draft.group.trim(), name: draft.name.trim(), sets: draft.sets.trim(),
      duration: draft.duration.trim(), tips: draft.tips.trim(),
      reps: section.timed ? "" : draft.reps.trim(), tempo: section.timed ? "" : draft.tempo.trim(),
    });
  }
  return (
    <Modal animationType={reduced ? "none" : "slide"} onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Page edge keyboardAvoided key={discard ? "discard" : picking ? "pick" : "entry"}>
          <Header title={picking ? "Thư viện bài tập" : title} onBack={close}
            backLabel={picking ? "Nhập tên bài" : discard ? "Quay lại" : "Hủy"} />
          {discard ? (
            <Sheet one flat>
              <ConfirmBox text="Bỏ thay đổi của bài tập này?" cancel="Tiếp tục sửa" busy={false} onCancel={close}>
                <Action label="Bỏ thay đổi" tone="danger" onPress={onClose} />
              </ConfirmBox>
            </Sheet>
          ) : picking ? (
            <ExercisePicker onSelect={item => {
              const muscle = muscleLabel(item.muscleGroup);
              setDraft({ ...draft, name: item.name, muscle, group: draft.group.trim() || muscle, imageUrl: item.imageUrl });
              setTiming(!!draft.tempo || !!draft.duration);
              setPicking(false);
            }} />
          ) : (
            <>
              <EntryExercise draft={draft} compact={compact} pick={() => setPicking(true)}
                offlineHint={groups ? "Bạn có thể nhập tên bài và xuất PDF khi mất mạng." : "Đang mất mạng, bạn vẫn tự nhập tên bài được."}
                rename={name => setDraft({ ...draft, name, imageUrl: draft.muscle ? null : draft.imageUrl, muscle: undefined })} />
              <Sheet one flat style={{ gap: 16 }}>
                {groups && (
                  <SessionName value={draft.group} compact={compact} groups={groups} change={group => setDraft({ ...draft, group })} />
                )}
                <View style={{ gap: 6 }}>
                  <Text style={type.label} onLayout={event => setLabelHeight(event.nativeEvent.layout.height)}>Nằm ở phần nào</Text>
                  <View style={styles.choices}>
                    {sections.map(item => (
                      <Chip key={item.key} soft label={item.label} selected={item.key === section.key}
                        style={compact ? { flexGrow: 1 } : !!groups && width >= 410 && styles.third}
                        onPress={() => setDraft({ ...draft, section: item.key })} />
                    ))}
                  </View>
                </View>
                <View>
                  <EntryCounter unit="hiệp" compact={compact} maxLength={max.sets} value={draft.sets}
                    change={sets => setDraft({ ...draft, sets })} />
                  {!section.timed && (
                    <EntryCounter unit="lần" compact={compact} maxLength={max.reps} value={draft.reps}
                      change={reps => setDraft({ ...draft, reps })} />
                  )}
                </View>
                <View style={{ gap: 8 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={section.timed ? "Chỉnh thời lượng" : timingLabel}
                    accessibilityState={{ expanded: timing }} style={styles.disclosure} onPress={() => setTiming(!timing)}>
                    <Text style={[type.label, { flex: 1 }]}>{timingLabel.replace("thời lượng", "thời lượng")}</Text>
                    <Arrow color={c.secondary} size={20} />
                  </Pressable>
                  {timing && (
                    <>
                      {!!section.hint && <Text style={type.small}>{section.hint}</Text>}
                      {!section.timed && (
                        <Input label="Nhịp độ (Tempo)" value={draft.tempo} maxLength={max.tempo} placeholder="3-1-1"
                          onChangeText={tempo => setDraft({ ...draft, tempo })} />
                      )}
                      <Input label="Thời lượng" value={draft.duration} maxLength={max.duration} placeholder="45 giây"
                        onChangeText={duration => setDraft({ ...draft, duration })} />
                    </>
                  )}
                </View>
                <View style={{ gap: 8, marginTop: 3, marginBottom: 4 }}>
                  <Text style={type.label}>Lưu ý <Text style={type.small}>không bắt buộc</Text></Text>
                  <Input hideLabel label="Lưu ý" value={draft.tips} maxLength={max.tips} multiline numberOfLines={1}
                    placeholder={compact ? "Hạ chậm" : "Ví dụ: hạ chậm 3 giây"} scrollEnabled={false}
                    style={{ minHeight: Math.max(49, noteHeight, labelHeight + 20), lineHeight: 24 }}
                    onContentSizeChange={event => setNoteHeight(event.nativeEvent.contentSize.height)}
                    onChangeText={tips => setDraft({ ...draft, tips })} />
                </View>
                {!valid && <Text style={type.small}>{groups ? "Cần có tên bài tập và tên buổi tập để lưu." : "Cần có tên bài tập để lưu."}</Text>}
                <Action label={initial.id ? "Lưu thay đổi" : groups ? "Thêm vào lịch" : "Thêm vào giáo án"} tone="primary" big onPress={save} disabled={!valid} />
              </Sheet>
            </>
          )}
        </Page>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  counter: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", paddingVertical: 14 },
  controls: { flexDirection: "row", alignItems: "center", gap: 10, width: 188, maxWidth: "100%" },
  count: { fontFamily: font.display, fontSize: 24, lineHeight: 32, minHeight: 48, flex: 1, minWidth: 0,
    textAlign: "center", padding: 0 },
  groupTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, marginTop: -15, marginBottom: -8 },
  stacked: { flexDirection: "column", alignItems: "flex-start", marginTop: 0, marginBottom: 0 },
  custom: { paddingHorizontal: 0, paddingRight: 20, paddingVertical: 12 },
  pencil: { position: "absolute", top: 16, right: 0 },
  quarter: { flexGrow: 1, flexBasis: "22%", paddingHorizontal: 8 },
  third: { flexGrow: 1, flexBasis: "30%", paddingHorizontal: 8 },
  pair: { flexGrow: 1, flexBasis: "42%", paddingHorizontal: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 4 },
  disclosure: { minHeight: 48, flexDirection: "row", gap: 8, alignItems: "center" },
});
