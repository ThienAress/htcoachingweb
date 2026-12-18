import type { DailyHabit, HabitMark, JournalDay } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice, Field } from "../meals/fields";
import { color, space, type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { TrackingResult } from "../ui/Tracking";
import { HabitEditor, type Definition } from "./HabitEditor";
import { SaveFailure } from "./ReportFields";
import { useDayWrite } from "./useDayWrite";
import { useReportWrite } from "./useReportWrite";

type Change =
  | { definition: Definition; habit?: DailyHabit }
  | { status: DailyHabit["status"]; habit: DailyHabit };

export function HabitList({ day, reload }: { day: JournalDay; reload: () => void }) {
  const { session: { journal }, profile } = useMember();
  const cache = useQueryClient();
  const { dateKey, canManageHabits } = day;
  const key = ["journal", profile.id, dateKey];
  const self = day.accessMode === "self_managed";
  const submitted = !self && day.status === "submitted";
  const [editor, setEditor] = useState<{ habit?: DailyHabit }>();
  const [archive, setArchive] = useState<DailyHabit>();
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
    setEditor(undefined);
    setArchive(undefined);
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
  const marksDisabled = disabled || !!editor || !!archive ||
    (submitted && (!canCorrect || reason.trim().length < 3));
  function reset() {
    mark.reset();
    change.reset();
    setEditor(undefined);
    setArchive(undefined);
  }
  function loadLatest() {
    reset();
    reload();
  }
  function complete(habitId: string, status: HabitMark["status"]) {
    change.reset();
    mark.run({
      expectedRevision: day.revision, action: submitted ? "correct" : "save",
      patch: { habitCompletions: [{ habitId, status }] },
      ...(submitted && { reason: reason.trim() }),
    });
  }
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">{self ? "Thói quen của tôi" : "Thói quen trong ngày"}</Text>
      <TrackingResult query={query} loading="Đang tải thói quen…">
        {({ items }) => (
          <>
            {!items.length && <Text style={type.small}>Chưa có thói quen trong ngày.</Text>}
            {canCorrect && canManageHabits && items.some(item => item.scheduledToday) && (
              <>
                <Field label="Lý do chỉnh sửa thói quen sau khi gửi" value={reason} maxLength={500} editable={!busy}
                  onChangeText={value => { mark.reset(); setReason(value); }} />
                <Text style={type.small}>Nhập ít nhất 3 ký tự. Đánh dấu sẽ dùng lượt cập nhật duy nhất của ngày.</Text>
              </>
            )}
            {items.map(item => {
              const { id, title, completion, scheduledToday } = item;
              const paused = item.status === "paused";
              const control = paused ? "Tiếp tục" : "Tạm dừng";
              return (
                <View style={styles.item} key={id}>
                  <View style={layout.row}>
                    <Text style={[type.label, layout.fill]}>{title}</Text>
                    <Text style={layout.accent}>{paused ? "Đã tạm dừng" : item.currentStreak + " ngày"}</Text>
                  </View>
                  <Text style={type.small}>
                    {item.createdByRole === "trainer" ? "HLV giao" : "Tự tạo"}
                    {!self && (item.visibility === "private" ? " · Riêng tư" : " · Đã chia sẻ")}
                  </Text>
                  {!!item.description && <Text style={type.body}>{item.description}</Text>}
                  {!paused && !scheduledToday && <Text style={type.small}>Không áp dụng hôm nay</Text>}
                  {!paused && (
                    <View style={layout.row}>
                      <Choice label="Hoàn thành" accessibilityLabel={"Đã làm, " + title} pair selected={completion === "completed"}
                        disabled={marksDisabled || !scheduledToday || completion === "completed"}
                        onPress={() => complete(id, "completed")} />
                      <Choice label="Bỏ qua" accessibilityLabel={"Bỏ qua, " + title} pair selected={completion === "skipped"}
                        disabled={marksDisabled || !scheduledToday || completion === "skipped"}
                        onPress={() => complete(id, "skipped")} />
                    </View>
                  )}
                  {item.createdByRole === "user" && !editor && !archive && (
                    <View style={layout.row}>
                      {!paused && <Action label="Sửa" accessibilityLabel={"Sửa " + title} disabled={disabled}
                        onPress={() => { reset(); setEditor({ habit: item }); }} />}
                      <Action label={control} accessibilityLabel={control + " " + title} disabled={disabled}
                        onPress={() => { mark.reset(); change.run({ habit: item, status: paused ? "active" : "paused" }); }} />
                      <Action label="Lưu trữ" accessibilityLabel={"Lưu trữ " + title} disabled={disabled}
                        onPress={() => { reset(); setArchive(item); }} />
                    </View>
                  )}
                </View>
              );
            })}
            {archive && (
              <View style={layout.stack}>
                <Text style={type.body}>Lưu trữ “{archive.title}”? Bạn sẽ không thể bật lại thói quen này.</Text>
                <Action label="Xác nhận lưu trữ" tone="danger" disabled={disabled} busy={change.pending}
                  onPress={() => change.run({ habit: archive, status: "archived" })} />
                <Action label="Hủy" disabled={busy} onPress={reset} />
              </View>
            )}
            {editor ? (
              <HabitEditor dateKey={dateKey} habit={editor.habit} self={self}
                disabled={disabled} busy={change.pending} cancel={reset} reset={change.reset}
                save={definition => change.run({ definition, habit: editor.habit })} />
            ) : !archive && (
              <Action label="Tạo thói quen cá nhân" disabled={disabled} onPress={() => { reset(); setEditor({}); }} />
            )}
            {(mark.pending || change.pending) && <Text style={type.small} accessibilityLiveRegion="polite">Đang lưu thói quen…</Text>}
            {mark.error && <SaveFailure error={mark.error} retry={mark.retry} reload={loadLatest} />}
            {change.error && <SaveFailure error={change.error} retry={change.retry} reload={loadLatest} />}
            {(change.success || mark.success) && <Notice success>Đã cập nhật thói quen.</Notice>}
          </>
        )}
      </TrackingResult>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.sm, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.border },
});
