import type { CoachLesson } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState, type RefObject } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { Chip, Input } from "../ui/Inputs";
import { BottomSheet, Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { useVietnamToday } from "../ui/useVietnamToday";
import { BookingClock } from "../workouts/BookingClock";
import { BookingDays } from "../workouts/BookingDays";
import {
  clockTime, conflict, dayLabel, duration, minutes, otherTimes, shortDay, startError, timeError, type Interval,
} from "../workouts/bookingTime";
import { exerciseType, monday } from "../workouts/labels";
import { TimeWarning } from "../workouts/TimeWarning";
import { useTrainingNow } from "../workouts/useTrainingNow";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { useKept, useKeptForm } from "./formWork";
import { ClientPicker, LessonClient } from "./LessonClient";
import { useMealAccessError } from "./mealAccess";

const types = ["Boxing", "Gym", "Cardio", "Yoga", "Stretching"];

/** Buổi mới gợi ý 08:00, hoặc giờ chẵn đầu tiên sau đó mà HLV còn trống. */
function freeStart(times: Interval[], day: string, now: number) {
  for (let hour = 8; hour <= 21; hour += 1) {
    const time = clockTime(hour * 60);
    if (!conflict(times, hour * 60, 60) && !startError(day, time, now)) return time;
  }
  return "08:00";
}

/** Lịch cũ chỉ có thứ trong tuần (0 là thứ hai), lấy ngày gần nhất từ hôm nay. */
function lessonDay(lesson: CoachLesson, today: string) {
  if (lesson.dateKey) return lesson.dateKey;
  const day = shiftDateKey(monday(today), lesson.dayOfWeek);
  return day < today ? shiftDateKey(day, 7) : day;
}

type Props = { lesson?: CoachLesson; close: (message?: string) => void };

export function LessonForm({ lesson, close }: Props) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { session: { coachClients } } = useMember();
  const offline = useOffline();
  const today = useVietnamToday();
  const now = useTrainingNow();
  const [client, setClient] = useKept<SelectedClient | undefined>("client", lesson?.client);
  const [day, setDay] = useKept("day", () => lesson ? lessonDay(lesson, today) : shiftDateKey(today, 1));
  const [picked, setPicked] = useKept("start", lesson?.startTime);
  const [length, setLength] = useKept("length", lesson ? duration(lesson) : 60);
  const [kind, setKind] = useKept("kind", lesson?.exerciseType ?? types[0]!);
  const [custom, setCustom] = useKept("custom", !types.includes(kind));
  const [notes, setNotes] = useKept("notes", lesson?.notes ?? "");
  const [panel, setPanel] = useState<"client" | "cancel" | "discard">();
  const [touched, setTouched] = useKept("touched", false);
  const busy = useClientRead(["busy", day], () => coachClients.busy(day));
  const times = otherTimes(busy.data ?? [], day, lesson && { ...lesson, occurrenceDateKey: lesson.dateKey ?? "" });

  const start = picked ?? freeStart(times, day, now);
  const end = start.length === 5 ? clockTime(minutes(start) + length) : "";
  const slot = { occurrenceDateKey: day, startTime: start, endTime: end, notes: notes.trim() };
  const input = { ...slot, clientId: client?.id ?? "", exerciseType: kind.trim() };
  const body = JSON.stringify(input);
  const [initial] = useKept("initial", body);
  const problem = timeError(slot, times, now, true) ?? (kind.trim() ? undefined : "Hãy nhập loại bài tập.");

  // Cùng nội dung thì giữ mã yêu cầu, để bấm lại sau khi mất mạng không tạo thêm buổi.
  const { attempt } = useKeptForm("lesson");
  const own = useRef<{ body: string; id: string } | null>(null);
  const key = attempt as RefObject<typeof own.current> | undefined ?? own;
  const active = useRef(false);
  const change = useMutation({
    networkMode: "always",
    mutationFn: async (cancel: boolean) => {
      const request = cancel ? "cancel" : body;
      if (key.current?.body !== request) key.current = { body: request, id: randomUUID() };
      const clientRequestId = key.current.id;
      if (!lesson) return coachClients.book({ ...input, clientRequestId });
      const { id, revision } = lesson;
      return cancel ? coachClients.cancelLesson(id, { revision, clientRequestId })
        : coachClients.editLesson(id, { ...input, revision, clientRequestId });
    },
    onSuccess: (_, cancel) => close((cancel ? "Đã hủy buổi của " : lesson ? "Đã đổi buổi của " : "Đã đặt buổi cho ") +
      (cancel ? lesson!.client : client!).name + (cancel ? "." : ", " + dayLabel(day) + ", " + start + " đến " + end + ".")),
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void busy.refetch();
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(change.error);
  const saving = change.isPending;
  const blocked = offline || saving;

  function send(cancel: boolean) {
    if (active.current || blocked) return;
    active.current = true;
    change.mutate(cancel);
  }

  /** Đổi nội dung thì lỗi của lần gửi trước không còn đúng. */
  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      change.reset();
      setTouched(true);
      set(value);
    };
  }

  function back() {
    if (saving) return;
    if (lesson ? body === initial : !touched) close();
    else setPanel("discard");
  }

  const message = change.error ? userMessage(change.error)
    : offline ? "Đang mất mạng. Hãy kết nối lại để lưu buổi dạy." : undefined;
  const title = (lesson ? "Đổi sang " : "Đặt ") + start + " đến " + end + ", " + shortDay(day);

  return (
    <Page tab edge>
      <Header title={lesson ? "Đổi buổi dạy" : "Đặt buổi dạy"} backLabel="Quay lại lịch dạy" onBack={back} />
      <Sheet one flat style={{ gap: 24 }}>
        <LessonClient client={client} disabled={saving} open={() => setPanel("client")} />
        <BookingDays coach today={today} day={day} onPick={edit(setDay)} disabled={saving} />
        <View>
          <BookingClock day={day} now={now} times={times} ready={busy.isSuccess} loading={busy.isPending} disabled={saving}
            start={start} length={length} onStart={edit(setPicked)} onLength={edit(setLength)} />
          {busy.isError && (
            <View style={{ gap: 8 }}>
              <Notice>Chưa tải được giờ bận của bạn.</Notice>
              <Action label="Thử lại" busy={busy.isFetching} onPress={() => { void busy.refetch(); }} />
            </View>
          )}
        </View>
        <View style={{ gap: 10 }}>
          <Text style={type.heading} accessibilityRole="header">Loại bài tập</Text>
          <View style={styles.types}>
            {types.map(value => (
              <Chip key={value} soft label={exerciseType(value)} selected={!custom && kind === value} disabled={saving}
                onPress={() => { setCustom(false); edit(setKind)(value); }} />
            ))}
            <Chip soft label="Khác" selected={custom} disabled={saving}
              onPress={() => { if (!custom) { setCustom(true); edit(setKind)(""); } }} />
          </View>
          {custom && (
            <Input label="Tên loại bài tập" value={kind} maxLength={50} placeholder="Ví dụ: Phục hồi vai" editable={!saving}
              onChangeText={edit(setKind)} />
          )}
        </View>
        <Input label="Ghi chú" value={notes} maxLength={200} multiline placeholder="Không bắt buộc. Khách cũng xem được."
          editable={!saving} onChangeText={edit(setNotes)} />
        <View style={{ gap: 12 }}>
          {!!message && !panel && <Notice>{message}</Notice>}
          {!!problem && <TimeWarning>{problem}</TimeWarning>}
          {client ? (
            <Action big tone="primary" label={problem ? "Chưa lưu được buổi này" : title}
              accessibilityLabel={problem ? undefined : "Lưu buổi dạy"} busy={saving && !panel}
              disabled={blocked || !!problem || !busy.isSuccess || (!!lesson && body === initial)} onPress={() => send(false)} />
          ) : (
            <Action big tone="primary" label="Chọn khách để đặt buổi" onPress={() => setPanel("client")} />
          )}
          {lesson && (
            <Action big tone="danger" label="Hủy buổi này" disabled={saving}
              onPress={() => { change.reset(); setPanel("cancel"); }} />
          )}
        </View>
        {panel === "client" && (
          <ClientPicker title="Buổi này của ai?" close={() => setPanel(undefined)} pick={({ id, name }) => {
            edit(setClient)({ id, name });
            setPanel(undefined);
          }} />
        )}
        {panel === "cancel" && lesson && (
          <BottomSheet label="Hủy buổi dạy" close={() => { if (!saving) setPanel(undefined); }} backdropColor={c.shade}>
            <Text style={type.title} accessibilityRole="header">Hủy buổi của {lesson.client.name}?</Text>
            <Text style={[type.body, { color: c.secondary }]}>
              {dayLabel(lessonDay(lesson, today))}, {lesson.startTime} đến {lesson.endTime}. Buổi này sẽ mất khỏi lịch tập của
              khách, bạn nhớ nhắn khách nhé.
            </Text>
            {!!message && <Notice>{message}</Notice>}
            <View style={{ flexDirection: width / fontScale < 320 ? "column" : "row", gap: 12 }}>
              <Action label="Giữ buổi" big style={styles.half} disabled={saving} onPress={() => setPanel(undefined)} />
              <Action label="Hủy buổi" accessibilityLabel="Xác nhận hủy buổi" big tone="primary" disabled={offline} busy={saving}
                style={[styles.half, { backgroundColor: c.danger }]} onPress={() => send(true)} />
            </View>
          </BottomSheet>
        )}
        {panel === "discard" && (
          <BottomSheet label="Bỏ thay đổi" close={() => setPanel(undefined)} backdropColor={c.shade}>
            <Text style={type.title}>Bỏ thông tin đã nhập?</Text>
            <Action big label="Tiếp tục chỉnh sửa" onPress={() => setPanel(undefined)} />
            <Action big label="Bỏ thay đổi" tone="danger" onPress={() => close()} />
          </BottomSheet>
        )}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  half: { flexGrow: 1, width: "auto", minWidth: "45%" },
});
