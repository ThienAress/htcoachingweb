import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import FileDown from "lucide-react-native/icons/file-down";
import { useRef, useState } from "react";
import { View } from "react-native";
import { color, type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { Text } from "../src/ui/Text";
import { TrackingHeader } from "../src/ui/Tracking";
import { ExerciseSuggestion } from "../src/workouts/ExerciseSuggestion";
import { muscleLabel } from "../src/workouts/labels";
import { entryDetails, groupEntries, newEntry, type PlanEntry } from "../src/workouts/planner";
import { shareWorkout } from "../src/workouts/shareWorkout";
import { WorkoutEntryEditor } from "../src/workouts/WorkoutEntryEditor";

function ExportButton({ entries }: { entries: PlanEntry[] }) {
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function exportPlan() {
    if (sending.current || !entries.length) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!(await shareWorkout(entries))) setError("Thiết bị chưa hỗ trợ chia sẻ tệp PDF.");
    } catch {
      setError("Chưa xuất được lịch tập. Hãy kiểm tra bộ nhớ thiết bị rồi thử lại.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={layout.stack}>
      {error && <Notice>{error}</Notice>}
      <Action label={error ? "Thử xuất lại PDF" : "Xuất lịch tập PDF"} disabled={!entries.length} busy={busy}
        tone="primary" icon={<FileDown size={20} color={color.surface} />} onPress={() => { void exportPlan(); }} />
    </View>
  );
}

function RemoveEntry({ name, onRemove }: { name?: string; onRemove: () => void }) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm) {
    return <Action label={name ? "Xóa bài" : "Xóa toàn bộ lịch"} tone="danger"
      accessibilityLabel={name ? "Xóa " + name : "Xóa toàn bộ lịch"} onPress={() => setConfirm(true)} />;
  }
  return (
    <View style={layout.stack}>
      <Text style={type.label}>{name ? "Xóa " + name + " khỏi lịch?" : "Xóa tất cả bài tập trong bản nháp?"}</Text>
      <Action label="Giữ lại" onPress={() => setConfirm(false)} />
      <Action label="Xác nhận xóa" tone="danger" onPress={onRemove} />
    </View>
  );
}

export default function WorkoutPlanner() {
  const { workouts, cacheKey, mode } = useCatalog();
  const { exerciseId = "" } = useLocalSearchParams<{ exerciseId?: string }>();
  const focused = useIsFocused();
  const [entries, setEntries] = useState<PlanEntry[]>([]);
  const [editing, setEditing] = useState<PlanEntry>();
  const exercise = useQuery({
    ...sessionRead, queryKey: ["exercise", cacheKey, exerciseId],
    queryFn: () => workouts.exercise(exerciseId), enabled: focused && !!exerciseId,
    staleTime: 60_000,
  });
  const selected = exerciseId && readable(exercise);
  const initial = selected ? newEntry(muscleLabel(selected.muscleGroup), selected.name) : editing;
  const groups = groupEntries(entries);
  function close() {
    if (exerciseId) router.setParams({ exerciseId: "" });
    setEditing(undefined);
  }
  function save(entry: PlanEntry) {
    if (entry.id) setEntries(rows => rows.map(row => row.id === entry.id ? entry : row));
    else {
      const row = { ...entry, id: randomUUID() };
      setEntries(rows => [...rows, row]);
    }
    close();
  }
  return (
    <Page tab>
      <TrackingHeader title="Tạo lịch tập PDF" />
      <View style={layout.card}>
        <Text style={type.heading} accessibilityLiveRegion="polite">
          {entries.length ? groups.length + " buổi · " + entries.length + " bài tập" : "Chưa có bài tập trong lịch."}
        </Text>
        <Text style={type.small}>Mỗi nhóm cơ hoặc tên buổi tạo một trang riêng. Bản nháp chỉ giữ trong phiên này. Hãy xuất PDF để lưu trên thiết bị.</Text>
        {exerciseId && !selected ? (
          <>
            <ReadStatus query={exercise} loading="Đang tải bài tập…" />
            <Action label="Hủy chọn bài" onPress={close} />
          </>
        ) : (
          <Action label="Thêm bài tập" tone={entries.length ? "secondary" : "primary"}
            onPress={() => setEditing(newEntry(entries.at(-1)?.group))} />
        )}
        <ExportButton entries={entries} />
      </View>
      {groups.map(({ group, sections }) => (
        <View key={group} style={layout.stack}>
          <Text style={type.title} accessibilityRole="header">{group}</Text>
          {sections.map(section => (
            <View key={section.name} style={layout.stack}>
              <Text style={layout.accent} accessibilityRole="header">{section.label}</Text>
              {section.exercises.map(row => (
                <View key={row.id} style={layout.card}>
                  <Text style={type.heading}>{row.name}</Text>
                  {!!entryDetails(row) && <Text style={type.body}>{entryDetails(row)}</Text>}
                  {!!row.tips && <Text style={type.small}>{row.tips}</Text>}
                  <View style={layout.row}>
                    <Action label="Sửa" accessibilityLabel={"Sửa " + row.name} onPress={() => setEditing(row)} />
                    <RemoveEntry name={row.name} onRemove={() => setEntries(rows => rows.filter(item => item.id !== row.id))} />
                  </View>
                </View>
              ))}
            </View>
          ))}
          <Action label={"Thêm bài vào " + group} onPress={() => setEditing(newEntry(group))} />
        </View>
      ))}
      {!!entries.length && <RemoveEntry onRemove={() => setEntries([])} />}
      {mode !== "public" && <ExerciseSuggestion />}
      {focused && initial && (
        <WorkoutEntryEditor key={exerciseId || initial.id} initial={initial} groups={groups.map(item => item.group)}
          onSave={save} onClose={close} />
      )}
    </Page>
  );
}
