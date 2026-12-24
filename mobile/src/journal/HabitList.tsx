import type { DailyHabit, HabitMark, JournalDay } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { layout } from "../ui/QueryContent";
import { BottomSheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TrackingResult } from "../ui/Tracking";
import { HabitEditor, type Definition } from "./HabitEditor";
import { HabitOptions } from "./HabitOptions";
import { HabitRow } from "./HabitRow";
import { SaveFailure } from "./ReportFields";
import { useDayWrite } from "./useDayWrite";
import { useReportWrite } from "./useReportWrite";

type Change =
  | { definition: Definition; habit?: DailyHabit }
  | { status: DailyHabit["status"]; habit: DailyHabit };
type Panel = { kind: "options"; habit: DailyHabit } | { kind: "editor"; habit?: DailyHabit };

export function HabitList({ day, reload }: { day: JournalDay; reload: () => void }) {
  const c = useTheme();
  const { session: { journal }, profile } = useMember();
  const cache = useQueryClient();
  const { dateKey, canManageHabits } = day;
  const key = ["journal", profile.id, dateKey];
  const self = day.accessMode === "self_managed";
  const submitted = !self && day.status === "submitted";
  const [panel, setPanel] = useState<Panel>();
  const [reason, setReason] = useState("");
  const query = useQuery({
    queryKey: [...key, "habits"],
    queryFn: () => journal.habits(dateKey),
  });
  const mark = useDayWrite(dateKey, () => setReason(""));
  const change = useReportWrite(key, ({ input, requestId }: { input: Change; requestId: string }) => {
    const { habit } = input;
    if ("status" in input) {
      return journal.changeStatus(input.habit.id, {
        status: input.status, expectedVersion: input.habit.version, requestId,
      });
    }
    const payload = { ...input.definition, requestId };
    return habit
      ? journal.updateHabit(habit.id, { ...payload, expectedVersion: habit.version })
      : journal.createHabit(payload);
  }, async () => {
    setPanel(undefined);
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["journal", profile.id], predicate: q => q.queryKey[3] === "habits" }),
      cache.invalidateQueries({ queryKey: [...key, "timeline"] }),
      cache.invalidateQueries({ queryKey: ["today", profile.id] }),
      cache.invalidateQueries({ queryKey: ["progress", profile.id] }),
    ]);
  });
  const busy = mark.active || query.isFetching;
  const disabled = busy || !canManageHabits;
  const canCorrect = submitted && !day.correctionCount;
  const marksDisabled = disabled || (submitted && (!canCorrect || reason.trim().length < 3));
  const items = query.data?.items ?? [];
  const planned = items.filter(item => item.scheduledToday && item.status !== "paused");
  function open(next?: Panel) {
    mark.reset();
    change.reset();
    setPanel(next);
  }
  function loadLatest() {
    open();
    reload();
  }
  function complete(habitId: string, status: HabitMark["status"]) {
    open();
    mark.run({
      expectedRevision: day.revision, action: submitted ? "correct" : "save",
      patch: { habitCompletions: [{ habitId, status }] },
      ...(submitted && { reason: reason.trim() }),
    });
  }
  const failure = change.error && <SaveFailure error={change.error} retry={change.retry} reload={loadLatest} />;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.title}>
        <Text style={[type.heading, layout.fill]} accessibilityRole="header">Thói quen</Text>
        {planned.length > 0 && <Text style={[type.body, { color: c.secondary }]}>
          {planned.filter(item => item.completion === "completed").length} trên {planned.length}
        </Text>}
      </View>
      <TrackingResult part query={query} loading="Đang tải thói quen…">
        {() => (
          <>
            {!items.length && <Text style={type.small}>Chưa có thói quen trong ngày.</Text>}
            {canCorrect && canManageHabits && planned.length > 0 && (
              <View style={styles.reason}>
                <Input label="Lý do chỉnh sửa thói quen sau khi gửi" value={reason} maxLength={500} editable={!busy}
                  onChangeText={value => { mark.reset(); setReason(value); }} />
                <Text style={type.small}>Nhập ít nhất 3 ký tự. Đánh dấu sẽ dùng lượt cập nhật duy nhất của ngày.</Text>
              </View>
            )}
            {items.map((item, index) => (
              <HabitRow key={item.id} habit={item} divider={index > 0} disabled={marksDisabled}
                complete={() => complete(item.id, "completed")} more={() => open({ kind: "options", habit: item })} />
            ))}
            {!panel && (mark.pending || change.pending) && (
              <Text style={type.small} accessibilityLiveRegion="polite">Đang lưu thói quen…</Text>
            )}
            {mark.error && <SaveFailure error={mark.error} retry={mark.retry} reload={loadLatest} />}
            {!panel && failure}
            {(change.success || mark.success) && <Notice success>Đã cập nhật thói quen.</Notice>}
            <Action small label="Tạo thói quen cá nhân" disabled={disabled} style={styles.create}
              icon={<Plus size={20} color={disabled ? c.secondary : c.text} />} onPress={() => open({ kind: "editor" })} />
          </>
        )}
      </TrackingResult>
      {panel && (
        <BottomSheet label={panel.kind === "options" ? "Tùy chọn thói quen" : "Thói quen cá nhân"}
          close={() => { if (!change.pending) open(); }}>
          {panel.kind === "options" ? (
            <HabitOptions habit={panel.habit} self={self} disabled={disabled} markDisabled={marksDisabled}
              needsReason={canCorrect && reason.trim().length < 3} pending={change.pending}
              skip={() => complete(panel.habit.id, "skipped")} edit={() => open({ kind: "editor", habit: panel.habit })}
              setStatus={status => change.run({ habit: panel.habit, status })} close={() => open()} />
          ) : (
            <HabitEditor dateKey={dateKey} habit={panel.habit} self={self} disabled={disabled} busy={change.pending}
              cancel={() => open()} reset={change.reset}
              save={definition => change.run({ definition, habit: panel.habit })} />
          )}
          {failure}
        </BottomSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: 12 },
  reason: { gap: 4, paddingVertical: 8 },
  create: { alignSelf: "flex-start", marginTop: 8 },
});
