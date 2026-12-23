import type { DailyHabit } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import Plus from "lucide-react-native/icons/plus";
import { useEffect, useState } from "react";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { SaveFailure } from "../journal/ReportFields";
import { useReportWrite } from "../journal/useReportWrite";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { QueryContent } from "../ui/QueryContent";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { ConfirmSheet } from "./ConfirmSheet";
import { KeptForm, useKeptForm } from "./formWork";
import { HabitSheet, type HabitInput } from "./HabitSheet";
import { useMealAccessError } from "./mealAccess";
import { weekdays, weekRange } from "./time";

type Change = { habit?: DailyHabit; input: HabitInput } | { habit: DailyHabit; input?: undefined };

function status(habit: DailyHabit, dateKey: string) {
  const { startDateKey, endDateKey } = habit.schedule;
  if (habit.completion === "completed") return "Đã hoàn thành";
  if (habit.completion === "skipped") return "Đã bỏ qua";
  if (habit.status === "paused") return "Tạm dừng";
  if (startDateKey > dateKey) return "Chưa tới tuần áp dụng";
  if (endDateKey && endDateKey < dateKey) return "Đã hết tuần áp dụng";
  return habit.scheduledToday ? "Chưa ghi nhận" : "Ngoài lịch";
}

function HabitRow({ habit, dateKey, divider, edit }: { habit: DailyHabit; dateKey: string; divider: boolean; edit: () => void }) {
  const c = useTheme();
  const { title, description, currentStreak, schedule: { daysOfWeek: days, startDateKey, endDateKey } } = habit;
  const mine = habit.createdByRole === "trainer";
  return (
    <ListRow divider={divider} title={title} hint={description || undefined} label={"Sửa thói quen " + title}
      onPress={mine ? edit : undefined}>
      <Text style={type.small}>
        {mine ? "HLV giao" : "Khách chia sẻ"}, {days.length === 7 ? "mỗi ngày" : days.map(day => weekdays[day]).join(", ")}
      </Text>
      {mine && !!endDateKey && <Text style={type.small}>Tuần {weekRange(startDateKey)}</Text>}
      <Text style={[type.caption, { color: habit.completion === "completed" ? c.success : c.secondary }]}>
        {status(habit, dateKey)}{currentStreak ? ", chuỗi " + currentStreak + " ngày" : ""}
      </Text>
    </ListRow>
  );
}

type Props = { client: SelectedClient; dateKey: string; today: string; onEdit: (editing: boolean) => void };

/** Thói quen HLV giao thì sửa và xóa được. Thói quen khách tự tạo rồi chia sẻ chỉ để xem. */
export function ClientHabits({ client, dateKey, today, onEdit }: Props) {
  const c = useTheme();
  const { session: { coachGoals }, profile } = useMember();
  const cache = useQueryClient();
  const offline = useOffline();
  const key = ["coach-clients", profile.id, client.id];
  const query = useClientRead([client.id, "habits", dateKey], () => coachGoals.habits(client.id, dateKey));
  const form = useKeptForm("habit");
  const panel = form.opened;
  const [message, setMessage] = useState<string>();
  const editing = !!panel;
  useEffect(() => {
    onEdit(editing);
    return () => onEdit(false);
  }, [onEdit, editing]);
  const write = useReportWrite([...key, "habit"], ({ input: { habit, input }, requestId }: { input: Change; requestId: string }) => {
    if (!input) return coachGoals.archiveHabit(habit.id, { requestId, expectedVersion: habit.version });
    return habit ? coachGoals.editHabit(habit.id, { ...input, requestId, expectedVersion: habit.version })
      : coachGoals.createHabit({ ...input, requestId, clientId: client.id });
  }, (_, { habit, input }) => {
    form.close();
    setMessage(!input ? "Đã xóa thói quen của khách." : habit ? "Đã cập nhật thói quen cho khách." : "Đã giao thói quen cho khách.");
    void cache.invalidateQueries({ queryKey: key });
  }, form.attempt);
  useMealAccessError(write.error, undefined, client.id);
  function open(next?: Pick<NonNullable<typeof panel>, "habit" | "removing">) {
    write.reset();
    setMessage(undefined);
    if (next) form.open({ ...next, client, day: dateKey === today ? undefined : dateKey });
    else form.close();
  }
  function reload() {
    open();
    void query.refetch();
  }
  return (
    <>
      <Action big tone="primary" label="Giao thói quen" icon={<Plus size={20} color={c.onPrimary} />} onPress={() => open({})} />
      {!!message && <Notice success>{message}</Notice>}
      <QueryContent query={query} loading="Đang tải thói quen…">
        {({ items }) => items.length ? (
          <Sheet>
            {items.map((habit, index) => (
              <HabitRow key={habit.id} habit={habit} dateKey={dateKey} divider={index > 0} edit={() => open({ habit })} />
            ))}
          </Sheet>
        ) : <Text style={type.body}>Chưa có thói quen được giao hoặc chia sẻ.</Text>}
      </QueryContent>
      {panel && !panel.removing && (
        <KeptForm name="habit">
          <HabitSheet habit={panel.habit} today={today} busy={write.pending} offline={offline} reset={write.reset} close={() => open()}
            failure={write.error && <SaveFailure error={write.error} retry={write.retry} reload={reload} />}
            save={input => write.run({ habit: panel.habit, input })} remove={() => open({ habit: panel.habit, removing: true })} />
        </KeptForm>
      )}
      {panel?.removing && panel.habit && (
        <ConfirmSheet danger title={"Xóa “" + panel.habit.title + "”?"} confirm="Xóa" cancel="Giữ lại" disabled={offline}
          text="Khách sẽ không còn thấy thói quen này. Nhật ký cũ của khách vẫn giữ nguyên." busy={write.pending}
          error={offline ? "Đang mất mạng. Hãy kết nối lại để xóa." : write.error ? userMessage(write.error) : undefined}
          onConfirm={() => write.run({ habit: panel.habit! })} close={write.error ? reload : () => open()} />
      )}
    </>
  );
}
