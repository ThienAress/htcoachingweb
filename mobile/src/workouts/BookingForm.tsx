import type { TrainingBooking } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useCallback, useEffect, useState } from "react";
import { BackHandler, StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { Input } from "../ui/Inputs";
import { BottomSheet, Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { BookingClock } from "./BookingClock";
import { BookingDays } from "./BookingDays";
import { BookingDone, ConfirmBooking } from "./BookingDialogs";
import { clockTime, dayLabel, duration, minutes, otherTimes, shortDay, timeError, type Slot } from "./bookingTime";
import { trainerLabel } from "./labels";
import { useTrainingNow } from "./useTrainingNow";

type Props = {
  booking?: TrainingBooking;
  trainer: string;
  defaultDay: string;
  busy: boolean;
  disabled: boolean;
  message?: string;
  created?: Slot;
  onSave: (slot: Slot) => void;
  onClose: () => void;
  clearError: () => void;
  another: () => void;
};

function BookingHeader({ trainer, booking }: Pick<Props, "trainer" | "booking">) {
  const c = useTheme();
  if (booking) return (
    <View style={styles.header}>
      <Text style={[type.body, { color: c.secondary }]}>
        Buổi đang đặt
      </Text>
      <Text style={type.title}>{dayLabel(booking.occurrenceDateKey)}, {booking.startTime} đến {booking.endTime}</Text>
    </View>
  );
  const initials = trainer.trim().split(/\s+/).slice(-2).map(word => word[0]).join("").toUpperCase();
  return (
    <View style={[styles.header, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
      <View style={[styles.avatar, { backgroundColor: c.panel }]}>
        <Text style={[type.label, { color: c.white }]}>{initials}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.heading}>{trainerLabel(trainer)}</Text>
        <Text style={[type.body, { color: c.secondary }]}>Huấn luyện viên phụ trách bạn</Text>
      </View>
    </View>
  );
}

export function BookingForm({
  trainer, booking, defaultDay, busy, disabled, message, created, onSave, onClose, clearError, another,
}: Props) {
  const { session, profile } = useMember();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [labelHeight, setLabelHeight] = useState(24);
  const scale = Math.max(fontScale, labelHeight / 24);
  const today = useVietnamToday();
  const now = useTrainingNow();
  const [day, setDay] = useState(booking?.occurrenceDateKey ?? defaultDay);
  const [start, setStart] = useState(booking?.startTime ?? "18:00");
  const [length, setLength] = useState(booking ? duration(booking) : 60);
  const [manualEnd, setManualEnd] = useState<string>();
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [panel, setPanel] = useState<"confirm" | "discard">();
  const validDate = day >= today && day <= shiftDateKey(today, 56);
  const query = useQuery({
    ...sessionRead, queryKey: ["booking-times", profile.id, day], enabled: validDate && !created,
    queryFn: () => session.workouts.busy(day),
  });
  const times = otherTimes(readable(query) ?? [], day, created ?? booking);
  const end = manualEnd ?? (start.length === 5 ? clockTime(minutes(start) + length) : "");
  const slot = { occurrenceDateKey: day, startTime: start, endTime: end, notes: notes.trim() };
  const error = created ? undefined : validDate ? timeError(slot, times, now) : "Hãy chọn ngày từ hôm nay đến 56 ngày tới.";
  const ready = query.isSuccess && !query.isFetching;
  const blocked = disabled || !ready || !!error || busy;
  const title = (booking ? "Đổi sang " : "Đặt ") + start + " đến " + end + ", " + shortDay(day);
  const dirty = notes.trim() !== (booking?.notes.trim() ?? "");

  const back = useCallback(() => {
    if (busy) return;
    if (created) onClose();
    else if (panel) {
      setPanel(undefined);
      clearError();
    } else if (dirty) setPanel("discard");
    else onClose();
  }, [busy, created, onClose, panel, clearError, dirty]);

  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => handler.remove();
  }, [back]);

  function changeLength(value: number) {
    setLength(value);
    setManualEnd(undefined);
  }

  function changeStart(value: string) {
    setStart(value);
    if (/^([01]\d|2[0-3]):(00|15|30|45)$/.test(value)) {
      changeLength(Math.min(length, 1440 - minutes(value)));
    }
  }

  function changeEnd(value: string) {
    setManualEnd(value);
    const span = duration({ startTime: start, endTime: value });
    if (value.length === 5 && span >= 15 && span <= 240 && span % 15 === 0) setLength(span);
  }

  function submit() {
    if (blocked) return;
    if (timeError(slot, times)) {
      setPanel(undefined);
      return;
    }
    onSave(slot);
  }

  return (
    <Page tab edge>
      <Header title={booking ? "Đổi giờ tập" : "Đặt lịch tập"} onBack={back} />
      <BookingHeader trainer={trainer} booking={booking} />
      <Sheet one flat style={{ gap: 24 }}>
        <BookingDays today={today} day={day} onPick={setDay} disabled={busy} />
        {validDate && !!query.error && <ReadStatus query={query} loading="Đang kiểm tra giờ bận…" errorTitle="Chưa kiểm tra được lịch" />}
        <BookingClock day={day} now={now} times={times} ready={ready} loading={validDate && query.isPending} disabled={busy} start={start}
          length={length} end={end} onStart={changeStart} onEnd={changeEnd} onLength={changeLength} />
        <View style={{ gap: 6 }}>
          <Text style={type.heading} onLayout={event => setLabelHeight(event.nativeEvent.layout.height)}>
            Ghi chú cho HLV
          </Text>
          <Input label="Ghi chú cho HLV" hideLabel value={notes} maxLength={200} multiline numberOfLines={2}
            placeholder={width / scale < 310 ? "Không bắt buộc" : "Không bắt buộc. Ví dụ: vai trái còn hơi đau"}
            editable={!busy} onChangeText={setNotes} style={{ minHeight: Math.max(78, 48 * scale + 20), lineHeight: 24 }} />
        </View>
        <View style={{ gap: 12 }}>
          {!!message && !panel && <Notice>{message}</Notice>}
          {!!error && (
            <View style={[styles.warning, { backgroundColor: c.warningBg }]}>
              <TriangleAlert size={22} color={c.warning} />
              <Text accessibilityRole="alert" style={[type.body, { flex: 1, color: c.text }]}>{error}</Text>
            </View>
          )}
          <Action big tone="primary" label={error ? "Giờ này chưa đặt được" : title}
            accessibilityLabel="Kiểm tra lịch" disabled={blocked} onPress={() => setPanel("confirm")} />
        </View>
        {created ? (
          <BookingDone slot={created} trainer={trainer} back={onClose} another={another} />
        ) : panel === "confirm" ? (
          <ConfirmBooking slot={slot} trainer={trainer} editing={!!booking} busy={busy} blocked={blocked}
            message={message ?? error} back={back} submit={submit} />
        ) : panel === "discard" && (
          <BottomSheet label="Bỏ ghi chú" close={back} backdropColor={c.shade}>
            <Text style={type.title}>Bỏ ghi chú đã nhập?</Text>
            <Action big label="Tiếp tục chỉnh sửa" onPress={back} />
            <Action big label="Bỏ thay đổi" tone="danger" onPress={onClose} />
          </BottomSheet>
        )}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 18 },
  avatar: { minWidth: 48, minHeight: 48, padding: 6, borderRadius: 32, justifyContent: "center", alignItems: "center" },
  warning: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, flexDirection: "row",
    alignItems: "center", gap: 12 },
});
