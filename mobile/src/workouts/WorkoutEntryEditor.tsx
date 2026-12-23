import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, View } from "react-native";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { useCatalog } from "../ui/CatalogAccess";
import { Action, Page } from "../ui/controls";
import { layout, Pager } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { muscleLabel, sectionLabel } from "./labels";
import { muscleGroups, workoutSections, type PlanEntry } from "./planner";

type PickExercise = (name: string, muscle: string) => void;

function ExercisePicker({ onSelect }: { onSelect: PickExercise }) {
  const { workouts, cacheKey } = useCatalog();
  const [page, setPage] = useState(1);
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");
  const filters = search ? { search } : {};
  const query = useQuery({
    ...sessionRead, queryKey: ["exercises", cacheKey, page, filters],
    queryFn: () => workouts.exercises(page, filters),
  });
  const data = readable(query);
  function find() {
    setSearch(value.trim());
    setPage(1);
  }
  return (
    <View style={layout.stack}>
      <Field label="Tìm trong thư viện" value={value} onChangeText={setValue} maxLength={100}
        returnKeyType="search" onSubmitEditing={find} placeholder="Tên bài tập hoặc nhóm cơ" />
      <Action label="Tìm bài" onPress={find} disabled={query.isFetching} />
      <ReadStatus query={query} loading="Đang tải thư viện…" />
      {data && (
        <>
          {!data.items.length && <Text style={type.small}>Chưa có kết quả. Bạn có thể tự nhập tên bài.</Text>}
          {data.items.map(item => (
            <Action key={item.id} label={item.name + " · " + muscleLabel(item.muscleGroup)}
              accessibilityLabel={"Chọn " + item.name} onPress={() => onSelect(item.name, muscleLabel(item.muscleGroup))} />
          ))}
          <Pager page={page} count={Math.ceil(data.total / data.limit)} onPage={setPage} disabled={query.isFetching} />
        </>
      )}
    </View>
  );
}

type Props = {
  initial: PlanEntry;
  groups: string[];
  onSave: (entry: PlanEntry) => void;
  onClose: () => void;
};

export function WorkoutEntryEditor({ initial, groups, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(initial);
  const original = useRef(initial);
  const [picking, setPicking] = useState(false);
  const [discard, setDiscard] = useState(false);
  const submitting = useRef(false);
  const offline = useOffline();
  const section = workoutSections.find(item => item.name === draft.section)!;
  const valid = !!draft.name.trim() && !!draft.group.trim();
  const selected = draft.group.split(" + ");
  function toggleMuscle(muscle: string) {
    const next = muscleGroups.filter(item => item === muscle ? !selected.includes(item) : selected.includes(item));
    setDraft({ ...draft, group: next.join(" + ") });
  }
  function selectExercise(name: string, group: string) {
    setDraft({ ...draft, name, group: draft.group.trim() || group });
    setPicking(false);
  }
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
    <Modal animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={layout.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Page keyboardAvoided key={discard ? "discard" : picking ? "pick" : "entry"}>
          <View style={layout.row}>
            <Text style={[type.screen, layout.fill]} accessibilityRole="header">
              {initial.id ? "Sửa bài tập" : "Thêm bài tập"}
            </Text>
            <Action label={picking ? "Nhập tên bài" : "Hủy"} onPress={close} />
          </View>
          {discard ? (
            <View style={layout.card}>
              <Text style={type.heading}>Bỏ thay đổi của bài tập này?</Text>
              <Action label="Tiếp tục sửa" onPress={() => setDiscard(false)} />
              <Action label="Bỏ thay đổi" tone="danger" onPress={onClose} />
            </View>
          ) : picking ? (
            <ExercisePicker onSelect={selectExercise} />
          ) : (
            <>
              <View style={layout.stack}>
                <Field label="Tên bài tập" placeholder="Ví dụ Dumbbell Press" maxLength={160}
                  value={draft.name} onChangeText={name => setDraft({ ...draft, name })} />
                <Action label="Chọn từ thư viện" onPress={() => setPicking(true)} disabled={offline} />
                {offline && <Text style={type.small}>Bạn có thể nhập tên bài và xuất PDF khi mất mạng.</Text>}
              </View>
              <View style={layout.card}>
                <Text style={type.heading}>Nhóm cơ</Text>
                <Text style={type.small}>Chọn một hay nhiều nhóm hoặc tự đặt tên buổi tập.</Text>
                <View style={layout.row}>
                  {muscleGroups.map(group => (
                    <Choice key={group} label={group} multiple pair selected={selected.includes(group)}
                      onPress={() => toggleMuscle(group)} />
                  ))}
                  {groups.filter(group => !muscleGroups.includes(group)).map(group => (
                    <Choice key={group} label={group} pair selected={draft.group === group}
                      onPress={() => setDraft({ ...draft, group })} />
                  ))}
                </View>
                <Field label="Tên buổi tập" placeholder="Ví dụ Toàn thân" maxLength={80}
                  value={draft.group} onChangeText={group => setDraft({ ...draft, group })} />
              </View>
              <View style={layout.stack}>
                <Text style={type.heading}>Phần của buổi tập</Text>
                <View style={layout.row}>
                  {workoutSections.map(item => (
                    <Choice key={item.name} pair label={sectionLabel(item.name)} selected={item.name === draft.section}
                      onPress={() => setDraft({ ...draft, section: item.name })} />
                  ))}
                </View>
                <Text style={type.small} accessibilityLiveRegion="polite">
                  {sectionLabel(section.name)} ({section.name}) · {section.hint}
                </Text>
              </View>
              <View style={layout.card}>
                <Field label="Số hiệp (Sets)" value={draft.sets} maxLength={20} placeholder="3"
                  onChangeText={sets => setDraft({ ...draft, sets })} />
                {!section.timed && (
                  <>
                    <Field label="Số lần lặp (Reps)" value={draft.reps} maxLength={30} placeholder="8–12"
                      onChangeText={reps => setDraft({ ...draft, reps })} />
                    <Field label="Nhịp độ (Tempo)" value={draft.tempo} maxLength={30} placeholder="3-1-1"
                      onChangeText={tempo => setDraft({ ...draft, tempo })} />
                  </>
                )}
                <Field label="Thời lượng" value={draft.duration} maxLength={40} placeholder="45 giây"
                  onChangeText={duration => setDraft({ ...draft, duration })} />
                <Field label="Lưu ý" value={draft.tips} maxLength={500} multiline
                  onChangeText={tips => setDraft({ ...draft, tips })} />
              </View>
              {!valid && <Text style={type.small}>Cần có tên bài tập và tên buổi tập để lưu.</Text>}
              <Action label={initial.id ? "Lưu thay đổi" : "Thêm vào lịch"} tone="primary" onPress={save} disabled={!valid} />
            </>
          )}
        </Page>
      </KeyboardAvoidingView>
    </Modal>
  );
}
