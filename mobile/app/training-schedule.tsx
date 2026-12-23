import { todayParams, type TrainingBooking } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ApiError, userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { shiftDateKey } from "../src/ui/dates";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { useOffline } from "../src/ui/useOffline";
import { useVietnamToday } from "../src/ui/useVietnamToday";
import { BookingForm } from "../src/workouts/BookingForm";
import { startError, type Slot } from "../src/workouts/bookingTime";
import { useTrainingNow } from "../src/workouts/useTrainingNow";
import { BookingActions } from "../src/workouts/BookingActions";
import { monday } from "../src/workouts/labels";
import { WeekHeader, WeekRows } from "../src/workouts/ScheduleWeek";

type Selection = { type: "create"; day?: string } | { type: "detail" | "edit" | "cancel"; item: TrainingBooking };

export default function TrainingSchedule() {
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ dateKey?: string; book?: string }>();
  const preset = todayParams.safeParse({ dateKey: params.dateKey });
  const dateKey = preset.success ? preset.data.dateKey : undefined;
  // Tab ẩn vẫn được giữ khi rời lịch. Mỗi lần mở phải bắt đầu từ ngày được chọn.
  return focused ? <ScheduleWeek key={dateKey ?? "today"} dateKey={dateKey} book={params.book === "1"} /> : null;
}

function ScheduleWeek({ dateKey, book }: { dateKey?: string; book: boolean }) {
  const c = useTheme();
  const { profile, session: { workouts } } = useMember();
  const today = useVietnamToday();
  const now = useTrainingNow();
  const [created, setCreated] = useState<Slot>();
  const [selected, setSelected] = useState<string>();
  const start = monday(selected ?? dateKey ?? today);
  const [choice, setChoice] = useState<Selection | undefined>(book ? { type: "create" } : undefined);
  const [message, setMessage] = useState("");
  const offline = useOffline();
  const cache = useQueryClient();
  const query = useQuery({
    ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => workouts.week(start),
  });
  const data = readable(query);
  // Chặn cả lần chạm trong cùng khung hình, trước khi Query báo trạng thái chờ.
  const active = useRef(false);
  const [saving, setSaving] = useState(false);
  const key = useRef<{ body: string; id: string } | null>(null);
  const mutation = useMutation({
    networkMode: "always",
    mutationFn: async (slot?: Slot) => {
      if (!choice || choice.type === "detail") throw new ApiError();
      const body = JSON.stringify([choice.type, choice.type === "create" ? null : [choice.item.id, choice.item.revision], slot]);
      if (key.current?.body !== body) key.current = { body, id: randomUUID() };
      const clientRequestId = key.current.id;
      if (choice.type === "cancel") return workouts.cancel(choice.item.id, { revision: choice.item.revision, clientRequestId });
      if (!slot) throw new ApiError();
      if (choice.type === "edit") return workouts.edit(choice.item.id, { ...slot, revision: choice.item.revision, clientRequestId });
      return workouts.book({ ...slot, clientRequestId });
    },
    onSuccess: async (result, slot) => {
      key.current = null;
      await Promise.all(["today", "schedule", "booking-times"].map(group =>
        cache.invalidateQueries({ queryKey: [group, profile.id] })));
      if (choice?.type === "create" && slot) {
        setCreated(slot);
        return;
      }
      setMessage(choice?.type === "cancel" ? "Đã hủy lịch tập." : "Đã đổi lịch tập.");
      setSelected(result.occurrenceDateKey);
      setChoice(undefined);
    },
    onError: error => {
      if (error instanceof ApiError && [403, 404, 409, 429].includes(error.status)) {
        void cache.invalidateQueries({ queryKey: ["schedule", profile.id] });
        void cache.invalidateQueries({ queryKey: ["booking-times", profile.id] });
      }
    },
    onSettled: () => {
      active.current = false;
      setSaving(false);
    },
  });
  function choose(next?: Selection) {
    if (active.current) return;
    setMessage("");
    setCreated(undefined);
    setChoice(next);
    mutation.reset();
  }
  const blocked = offline || query.isError || query.isFetching || saving;
  function save(slot?: Slot) {
    if (active.current || blocked) return;
    active.current = true;
    setSaving(true);
    mutation.mutate(slot);
  }
  const current = choice && choice.type !== "create" ? data?.items.find(row => row.id === choice.item.id) : undefined;
  const changed = choice && choice.type !== "create" && data && current?.revision !== choice.item.revision;
  const error = mutation.error ? userMessage(mutation.error) : undefined;
  const warning = offline ? "Đang mất mạng. Hãy kết nối lại để thay đổi lịch." : changed
    ? "Lịch đã thay đổi. Hãy mở lại buổi tập." : undefined;
  const editing = choice?.type === "edit" || (choice?.type === "create" && (data?.trainerName || created));

  if (editing && data) {
    const initial = selected ?? dateKey ?? start;
    const first = initial > today && initial <= shiftDateKey(today, 56) ? initial : today;
    // Nếu còn dưới nửa giờ tới mốc gợi ý 18:00, mở sẵn ngày mai. Vẫn có thể chọn hôm nay.
    const defaultDay = first === today && startError(today, "18:00", now + 30 * 60_000) ? shiftDateKey(today, 1) : first;
    const day = choice.type === "create" && choice.day ? choice.day : defaultDay;
    const booking = choice.type === "edit" ? choice.item : undefined;
    const trainer = data.trainerName ?? booking?.trainerName ?? "";
    const unavailable = !trainer || (booking && !current?.canEdit);
    return (
      <BookingForm key={choice.type === "create" ? choice.day ?? "new" : booking?.id}
        booking={booking} trainer={trainer} defaultDay={day} created={created}
        disabled={blocked || !!changed || !!unavailable} busy={saving}
        message={error ?? warning ?? (unavailable ? "Hiện chưa thể thay đổi buổi tập này." : undefined)}
        clearError={mutation.reset} onSave={save} onClose={() => {
          if (created) setSelected(created.occurrenceDateKey);
          choose();
        }} another={() => {
          if (!created) return;
          const tomorrow = shiftDateKey(created.occurrenceDateKey, 1);
          choose({ type: "create", day: tomorrow <= shiftDateKey(today, 56) ? tomorrow : defaultDay });
        }} />
    );
  }

  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Header title="Lịch tập" />
      <WeekHeader start={start} today={today} change={day => { choose(); setSelected(day); }} />
      <Sheet one flat>
        <ReadStatus query={query} loading="Đang tải lịch tập…" errorTitle="Chưa tải được lịch tập" />
        {!!warning && !choice && <Notice>{warning}</Notice>}
        {!!message && <Notice success>{message}</Notice>}
        {data && (
          <>
            {!data.items.length && (
              <Text style={[type.body, { color: c.secondary, marginBottom: 16 }]}>Tuần này chưa có lịch tập.</Text>
            )}
            <WeekRows items={data.items} start={start} open={item => choose({ type: "detail", item })} />
            {!data.trainerName && (
              <Text style={[type.body, { marginTop: 18 }]}>Bạn cần gói còn buổi và HLV phụ trách để đặt lịch.</Text>
            )}
            <Action label="Đặt lịch tập" tone="primary" big style={{ marginTop: 18 }}
              disabled={!data.trainerName || blocked} onPress={() => choose({ type: "create" })} />
            {(choice?.type === "detail" || choice?.type === "cancel") && (
              <BookingActions item={choice.item} confirm={choice.type === "cancel"} busy={saving}
                disabled={blocked || !!changed || !current?.canCancel} message={error ?? warning}
                onClose={() => choose(choice.type === "cancel" ? { type: "detail", item: choice.item } : undefined)}
                onCancel={() => choose({ type: "cancel", item: choice.item })}
                onEdit={() => choose({ type: "edit", item: choice.item })} onSave={() => save()} />
            )}
          </>
        )}
      </Sheet>
    </Page>
  );
}
