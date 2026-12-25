import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Trash from "lucide-react-native/icons/trash-2";
import { useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action, Notice, Page } from "../src/ui/controls";
import { BottomSheet, Header, IconButton, ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { ExerciseThumbnail } from "../src/workouts/ExerciseMedia";
import { ExerciseSuggestion } from "../src/workouts/ExerciseSuggestion";
import { muscleLabel } from "../src/workouts/labels";
import { entryDetails, groupEntries, newEntry, sessionTitle, type PlanEntry } from "../src/workouts/planner";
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
    <View style={{ gap: 12 }}>
      {!!error && <Notice>{error}</Notice>}
      <Action label={error ? "Thử xuất lại PDF" : "Xuất lịch tập PDF"} accessibilityLabel={error ? "Thử xuất lại PDF" : "Xuất lịch tập PDF"} disabled={!entries.length} busy={busy}
        tone="primary" big onPress={() => { void exportPlan(); }} />
    </View>
  );
}

function RemoveEntry({ name, onRemove }: { name?: string; onRemove: () => void }) {
  const c = useTheme();
  const [confirm, setConfirm] = useState(false);
  const close = () => setConfirm(false);
  return (
    <>
      {name ? (
        <IconButton label={"Xóa " + name} soft onPress={() => setConfirm(true)}>
          <Trash size={20} color={c.text} />
        </IconButton>
      ) : (
        <Action label="Xóa toàn bộ lịch" accessibilityLabel="Xóa toàn bộ lịch" tone="danger" big style={{ backgroundColor: "transparent" }}
          onPress={() => setConfirm(true)} />
      )}
      {confirm && (
        <BottomSheet label={name ? "Xóa bài tập" : "Xóa lịch tập"} close={close} backdropColor={c.shade}>
          <Text style={type.heading}>{name ? "Xóa " + name + " khỏi lịch?" : "Xóa tất cả bài tập trong bản nháp?"}</Text>
          <Action label="Giữ lại" onPress={close} />
          <Action label="Xác nhận xóa" tone="danger" onPress={onRemove} />
        </BottomSheet>
      )}
    </>
  );
}

type SessionProps = {
  session: ReturnType<typeof groupEntries>[number];
  edit: (entry: PlanEntry) => void;
  remove: (id: string) => void;
};

function PlanSession({ session: { group, sections }, edit, remove }: SessionProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [headingHeight, setHeadingHeight] = useState(30);
  const compact = width / fontScale < 380 || (width < 600 && headingHeight > 36);
  return (
    <View>
      <Text style={type.title} accessibilityRole="header"
        onLayout={event => setHeadingHeight(event.nativeEvent.layout.height)}>{sessionTitle(group)}</Text>
      {sections.map(section => (
        <View key={section.name}>
          {(sections.length > 1 || section.name !== "COMPOUND TRAINING") && (
            <Text style={[type.caption, { color: c.primary, marginTop: 12 }]}>{section.label}</Text>
          )}
          {section.exercises.map((row, index) => {
            const actions = (
              <View style={styles.actions}>
                <IconButton label={"Sửa " + row.name} soft onPress={() => edit(row)}>
                  <Pencil size={20} color={c.text} />
                </IconButton>
                <RemoveEntry name={row.name} onRemove={() => remove(row.id)} />
              </View>
            );
            return (
              <ListRow key={row.id} flat title={row.name} hint={entryDetails(row)} divider={index > 0}
                style={styles.row} leading={<ExerciseThumbnail uri={row.imageUrl} size={60} />}
                trailing={!compact && actions}>
                {!!row.tips && <Text style={type.small}>{row.tips}</Text>}
                {compact && actions}
              </ListRow>
            );
          })}
        </View>
      ))}
      <Action label="Thêm bài vào buổi này" accessibilityLabel={"Thêm bài vào " + group}
        icon={<Plus size={18} color={c.text} style={{ flexShrink: 0 }} />} onPress={() => edit(newEntry(group))} />
    </View>
  );
}

export default function WorkoutPlanner() {
  const c = useTheme();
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
  const muscle = selected ? muscleLabel(selected.muscleGroup) : "";
  const initial = selected ? { ...newEntry(muscle, selected.name), muscle, imageUrl: selected.imageUrl } : editing;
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
  const start = () => setEditing(newEntry());
  return (
    <Page tab edge>
      <Header title="Tạo lịch tập" actions={!!entries.length && !exerciseId && (
        <IconButton label="Thêm bài tập" onPress={start} style={{ backgroundColor: "transparent" }}>
          <Plus size={24} color={c.text} />
        </IconButton>
      )} />
      <Text style={[type.body, styles.summary, { color: c.secondary }]} accessibilityLiveRegion="polite">
        {entries.length ? (
          <><Text style={[type.body, { color: c.secondary }]}>{groups.length + " buổi, " + entries.length + " bài tập"}</Text>. Lịch này chưa lưu, xuất PDF để giữ lại.</>
        ) : (
          <><Text style={[type.body, { color: c.secondary }]}>Chưa có bài tập trong lịch.</Text> Mỗi buổi tập được xuất thành một trang PDF.</>
        )}
      </Text>
      <Sheet one flat style={{ gap: 24 }}>
        {!!exerciseId && !selected && (
          <View style={{ gap: 12 }}>
            <ReadStatus part query={exercise} loading="Đang tải bài tập…" errorTitle="Chưa tải được bài tập" />
            <Action label="Hủy chọn bài" onPress={close} />
          </View>
        )}
        {!exerciseId && !entries.length && <Action label="Thêm bài tập" tone="primary" big onPress={start} />}
        {groups.map(session => (
          <PlanSession key={session.group} session={session} edit={setEditing}
            remove={id => setEntries(rows => rows.filter(row => row.id !== id))} />
        ))}
        <View style={{ gap: 8 }}>
          <ExportButton key={entries.length ? "ready" : "empty"} entries={entries} />
          {!!entries.length && <RemoveEntry onRemove={() => setEntries([])} />}
        </View>
        {mode !== "public" && <ExerciseSuggestion />}
        {focused && initial && (
          <WorkoutEntryEditor key={exerciseId || initial.id} initial={initial} groups={groups.map(item => item.group)}
            onSave={save} onClose={close} />
        )}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  summary: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 18 },
  row: { paddingVertical: 16, gap: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
});
