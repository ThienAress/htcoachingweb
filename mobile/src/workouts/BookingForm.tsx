import { busyTimesQuery, type TrainingBooking } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { maskTime } from "../coach/time";
import { Field } from "../meals/fields";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { layout, QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay } from "./labels";

export type Slot = { occurrenceDateKey: string; startTime: string; endTime: string; notes: string };
type Props = {
  booking?: TrainingBooking;
  defaultDay: string;
  busy: boolean;
  disabled: boolean;
  onSave: (slot: Slot) => void;
  onClose: () => void;
};

function timeError({ occurrenceDateKey: date, startTime, endTime }: Slot) {
  const quarter = /^([01]\d|2[0-3]):(00|15|30|45)$/;
  if (!quarter.test(startTime) || !quarter.test(endTime)) return "Chọn giờ theo bước 15 phút, ví dụ 18:15.";
  const start = Date.parse(date + "T" + startTime + ":00+07:00");
  const endDate = endTime === "00:00" ? shiftDateKey(date, 1) : date;
  const minutes = (Date.parse(endDate + "T" + endTime + ":00+07:00") - start) / 60_000;
  if (minutes < 15 || minutes > 240) return "Buổi tập cần kéo dài từ 15 phút đến 4 giờ.";
  if (start <= Date.now() || start > Date.now() + 56 * 86_400_000) return "Hãy chọn giờ trong 56 ngày tới.";
}

export function BookingForm({ booking, defaultDay, busy, disabled, onSave, onClose }: Props) {
  const { session, profile } = useMember();
  const [day, setDay] = useState(displayDay(booking?.occurrenceDateKey ?? defaultDay));
  const [startTime, setStart] = useState(booking?.startTime ?? "18:00");
  const [endTime, setEnd] = useState(booking?.endTime ?? "19:00");
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [confirm, setConfirm] = useState(false);
  const occurrenceDateKey = day.split("/").reverse().join("-");
  const today = useVietnamToday();
  const validDate = busyTimesQuery.safeParse({ occurrenceDateKey }).success &&
    occurrenceDateKey >= today && occurrenceDateKey <= shiftDateKey(today, 56);
  const query = useQuery({
    queryKey: ["booking-times", profile.id, occurrenceDateKey], enabled: validDate,
    queryFn: () => session.workouts.busy(occurrenceDateKey), networkMode: "always",
  });
  const slot = { occurrenceDateKey, startTime, endTime, notes: notes.trim() };
  const error = validDate ? timeError(slot) : "Hãy chọn ngày từ hôm nay đến 56 ngày tới.";
  const blocked = disabled || !!error || !query.isSuccess || query.isFetching;
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">{booking ? "Đổi lịch tập" : "Đặt lịch tập"}</Text>
      <Field label="Ngày tập (ngày/tháng/năm)" keyboardType="number-pad" value={day} maxLength={10}
        editable={!confirm && !busy} onChangeText={value => setDay(maskTime(value, "/"))} />
      {validDate && (
        <QueryContent query={query} loading="Đang kiểm tra giờ bận…">
          {times => <Text style={type.body}>{times.length
            ? "Giờ bận của HLV · " + times.map(time => time.startTime + "–" + time.endTime).join(", ")
            : "HLV chưa có lịch bận trong ngày."}</Text>}
        </QueryContent>
      )}
      <Field label="Giờ bắt đầu" keyboardType="number-pad" maxLength={5} value={startTime}
        editable={!confirm && !busy} onChangeText={value => setStart(maskTime(value, ":"))} />
      <Field label="Giờ kết thúc" keyboardType="number-pad" maxLength={5} value={endTime}
        editable={!confirm && !busy} onChangeText={value => setEnd(maskTime(value, ":"))} />
      <Text style={type.small}>Giờ Việt Nam · Chọn theo bước 15 phút.</Text>
      <Field label="Ghi chú" value={notes} maxLength={200} multiline editable={!confirm && !busy} onChangeText={setNotes} />
      {!!error && <Text style={type.body} accessibilityRole="alert">{error}</Text>}
      {confirm && <Text style={type.label}>{day} · {startTime}–{endTime}. Bạn chỉ được đổi lịch một lần mỗi 24 giờ.</Text>}
      <Action tone="primary" label={confirm ? (booking ? "Xác nhận đổi lịch" : "Xác nhận đặt lịch") : "Kiểm tra lịch"}
        busy={busy} disabled={blocked} onPress={() => confirm ? onSave(slot) : setConfirm(true)} />
      <Action label={confirm ? "Sửa thông tin" : "Đóng"} onPress={() => confirm ? setConfirm(false) : onClose()}
        disabled={busy} />
    </View>
  );
}
