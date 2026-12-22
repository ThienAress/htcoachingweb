import type { CheckinOption, CoachCheckin } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { Modal, Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { vietnamDateKey } from "../ui/dates";
import { useCheckinMutation, useReceipt } from "./queries";
import { checkinTime, maskTime, parseTime } from "./time";

const groups = ["Ngực", "Lưng", "Chân", "Vai", "Tay", "Bụng", "Cardio", "Boxing"];

type Props = {
  target: CheckinOption | CoachCheckin;
  onCancel: () => void;
  onSaved: (checkin: CoachCheckin) => void;
};

export function CheckinForm({ target, onCancel, onSaved }: Props) {
  const { session: { checkins } } = useMember();
  const { show, replace } = useReceipt();
  const editing = "time" in target;
  const [original] = useState(() => editing ? target.time : new Date().toISOString());
  const [clientRequestId] = useState(() => editing ? "" : randomUUID());
  const [day, setDay] = useState(() => checkinTime(original).day);
  const [hour, setHour] = useState(() => checkinTime(original).hour);
  const [changing, setChanging] = useState(false);
  const [muscle, setMuscle] = useState(editing ? target.muscle : "");
  const [note, setNote] = useState(editing ? target.note : "");
  const [confirm, setConfirm] = useState(false);
  const time = parseTime(day, hour, original);
  const selected = muscle.split(", ").filter(Boolean);
  const last = !editing && target.sessions === 1;
  const previous = !editing && target.checkedInTodayAt;
  const repeat = previous && time && vietnamDateKey(new Date(time)) === vietnamDateKey(new Date(previous));
  const remaining = editing ? target.remainingSessions : target.sessions;
  const valid = Boolean(muscle.trim() && time);
  const { error, busy, submit } = useCheckinMutation(async () => {
    if (!valid) throw new ApiError("Hãy kiểm tra thời gian và nhóm cơ.");
    const fields = { time, muscle: muscle.trim(), note };
    if (editing) return checkins.edit(target.id, fields);
    const result = await checkins.create({ ...fields, orderId: target.id, clientRequestId });
    return result.checkin;
  }, checkin => {
    if (editing) replace(target.id, checkin);
    else show(checkin);
    onSaved(checkin);
  });

  function toggle(group: string) {
    const next = selected.includes(group) ? selected.filter(value => value !== group) : [...selected, group];
    setMuscle(next.join(", "));
  }

  function back() {
    if (busy) return;
    if (confirm && !error) setConfirm(false);
    else onCancel();
  }

  function saveLabel() {
    if (busy) return "Đang lưu…";
    if (editing) return "Lưu thay đổi";
    if (!confirm) return "Tiếp tục";
    if (error) return "Thử lại";
    if (last) return "Check-in buổi cuối";
    return repeat ? "Vẫn check-in" : "Xác nhận check-in";
  }

  const rejected = error instanceof ApiError && ["CHECKIN_ORDER_UNAVAILABLE", "CHECKIN_ORDER_FORBIDDEN",
    "CHECKIN_EDIT_FORBIDDEN", "TRAINING_CHECKIN_NOT_FOUND"].includes(error.code);

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={back}>
      <Page>
        <View style={layout.stack}>
          <Text style={type.title} accessibilityRole="header">
            {editing ? "Sửa check-in của " : "Check-in cho "}{target.name}
          </Text>
          <Text style={type.body}>{target.package} · còn {remaining} buổi{editing ? " sau lần này" : ""}</Text>
        </View>
        {last && <Notice>Đây là buổi cuối của gói. Sau buổi này gói kết thúc, khách chỉ còn xem lại dữ liệu cũ.</Notice>}
        {repeat && previous ? (
          <Notice>{target.name + " đã check-in lúc " + checkinTime(previous).hour +
            " hôm nay. Chỉ check-in thêm nếu khách tập buổi thứ hai."}</Notice>
        ) : null}
        {rejected ? (
          <>
            <Notice>{userMessage(error)}</Notice>
            <Action label="Đã hiểu" onPress={onCancel} />
          </>
        ) : (
          <>
            {confirm ? (
              <View style={layout.card}>
                <Text style={type.label}>Lần check-in này sẽ trừ 1 buổi, còn {remaining - 1} buổi.</Text>
                <Text style={type.body}>{hour} · {day}</Text>
                <Text style={type.body}>{muscle}</Text>
                {note ? <Text style={type.body}>{note}</Text> : null}
              </View>
            ) : (
              <>
                {changing ? (
                  <View style={layout.stack}>
                    <Field label="Ngày (ngày/tháng/năm)" keyboardType="number-pad" placeholder="Ví dụ 15/02/2026"
                      value={day} onChangeText={value => setDay(maskTime(value, "/"))} editable={!busy} />
                    <Field label="Giờ (giờ:phút)" keyboardType="number-pad" placeholder="Ví dụ 07:30"
                      value={hour} onChangeText={value => setHour(maskTime(value, ":"))} editable={!busy} />
                    {!time && <Notice>Hãy nhập ngày từ đầu năm nay và giờ hợp lệ theo giờ Việt Nam.</Notice>}
                  </View>
                ) : (
                  <View style={layout.row}>
                    <Text style={type.label}>{hour} · {day}</Text>
                    <Action label="Đổi" accessibilityLabel="Đổi thời gian" disabled={busy} onPress={() => setChanging(true)} />
                  </View>
                )}
                {editing ? (
                  <Field label="Nhóm cơ" maxLength={200} value={muscle} onChangeText={setMuscle} editable={!busy} />
                ) : (
                  <View style={layout.stack}>
                    <Text style={type.label}>Nhóm cơ</Text>
                    <View style={layout.row}>
                      {groups.map(group => (
                        <Choice key={group} label={group} selected={selected.includes(group)}
                          multiple onPress={() => toggle(group)} />
                      ))}
                    </View>
                  </View>
                )}
                {!muscle.trim() && <Text style={type.small}>Chọn ít nhất một nhóm cơ.</Text>}
                <Field label="Ghi chú" multiline placeholder="Không bắt buộc" editable={!busy}
                  value={note} maxLength={editing ? 2000 : 500} onChangeText={setNote} />
              </>
            )}
            {error && <Notice>{userMessage(error)}</Notice>}
            <Action label={saveLabel()} tone="primary" busy={busy} disabled={!valid}
              onPress={editing || confirm ? submit : () => setConfirm(true)} />
            <Action label={confirm && !error ? "Quay lại" : "Hủy"} disabled={busy} onPress={back} />
          </>
        )}
      </Page>
    </Modal>
  );
}
