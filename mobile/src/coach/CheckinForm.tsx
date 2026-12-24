import type { CheckinOption, CoachCheckin } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import Clock from "lucide-react-native/icons/clock";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice } from "../ui/controls";
import { vietnamDateKey } from "../ui/dates";
import { Chip, Input } from "../ui/Inputs";
import { BottomSheet } from "../ui/Surfaces";
import { useCheckinMutation, useReceipt } from "./queries";
import { SheetTitle } from "./SheetTitle";
import { checkinTime, dayName, maskTime, parseTime } from "./time";
import { Text } from "../ui/Text";
import { Problem } from "../ui/Notice";

const groups = ["Ngực", "Lưng", "Chân", "Vai", "Tay", "Bụng", "Cardio", "Boxing"];

type Props = {
  target: CheckinOption | CoachCheckin;
  onCancel: () => void;
  onSaved: (checkin: CoachCheckin) => void;
};

export function CheckinForm({ target, onCancel, onSaved }: Props) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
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
  // Buổi cuối và buổi thứ hai trong ngày hỏi lại một lần; các buổi khác nút đã ghi rõ số buổi còn lại.
  const risky = !editing && Boolean(last || repeat);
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

  // Gửi lỗi thì khóa nội dung: lần thử lại phải trùng mã và dữ liệu đã gửi để không trừ hai buổi.
  const summary = !editing && Boolean(confirm || error);

  function saveLabel() {
    if (busy) return "Đang lưu…";
    if (editing) return "Lưu thay đổi";
    if (error) return "Thử lại";
    if (!risky) return "Check-in, còn " + (remaining - 1) + " buổi";
    if (!confirm) return "Tiếp tục";
    return last ? "Check-in buổi cuối" : "Vẫn check-in";
  }

  const rejected = error instanceof ApiError && ["CHECKIN_ORDER_UNAVAILABLE", "CHECKIN_ORDER_FORBIDDEN",
    "CHECKIN_EDIT_FORBIDDEN", "TRAINING_CHECKIN_NOT_FOUND"].includes(error.code);

  return (
    <BottomSheet label={(editing ? "Sửa check-in của " : "Check-in cho ") + target.name} close={back}>
      <SheetTitle title={target.name} leading={<Avatar name={target.name} />} closeLabel="Đóng phiếu check-in" disabled={busy}
        hint={(editing ? "Sửa check-in, " : "") + target.package + ", còn " + remaining + " buổi" + (editing ? " sau buổi này" : "")}
        onClose={onCancel} />
      {last && <Notice tone="warning">Đây là buổi cuối của gói. Sau buổi này gói kết thúc, khách chỉ còn xem lại dữ liệu cũ.</Notice>}
      {repeat && previous ? (
        <Notice tone="warning">{target.name + " đã check-in lúc " + checkinTime(previous).hour +
          " hôm nay. Chỉ check-in thêm nếu khách tập buổi thứ hai."}</Notice>
      ) : null}
      {rejected ? (
        <>
          <Notice>{userMessage(error)}</Notice>
          <Action big label="Đã hiểu" onPress={onCancel} />
        </>
      ) : (
        <>
          {summary ? (
            <View style={[styles.summary, { backgroundColor: c.muted }]}>
              <Text style={type.label}>Lần check-in này sẽ trừ 1 buổi, còn {remaining - 1} buổi.</Text>
              <Text style={type.body}>{hour}, {dayName(day)}</Text>
              <Text style={type.body}>{muscle}</Text>
              {note ? <Text style={type.body}>{note}</Text> : null}
            </View>
          ) : (
            <>
              {changing ? (
                <View style={styles.times}>
                  <Input label="Ngày" accessibilityLabel="Ngày (ngày/tháng/năm)" keyboardType="number-pad" placeholder="Ví dụ 15/02/2026"
                    containerStyle={styles.time} value={day} onChangeText={value => setDay(maskTime(value, "/"))} editable={!busy} />
                  <Input label="Giờ" accessibilityLabel="Giờ (giờ:phút)" keyboardType="number-pad" placeholder="Ví dụ 07:30"
                    containerStyle={styles.time} value={hour} onChangeText={value => setHour(maskTime(value, ":"))} editable={!busy} />
                  <Problem>{!time && "Hãy nhập ngày từ đầu năm nay và giờ hợp lệ theo giờ Việt Nam."}</Problem>
                </View>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel="Đổi thời gian" accessibilityHint={hour + ", " + dayName(day)}
                  disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => setChanging(true)}
                  style={({ pressed }) => [styles.clock, { backgroundColor: c.muted }, pressed && { opacity: 0.7 }]}>
                  <Clock size={24} color={c.primary} />
                  <Text style={[type.label, { flex: 1 }]}>{hour}, {dayName(day)}</Text>
                  <Text style={[type.label, { color: c.primary }]}>Đổi</Text>
                </Pressable>
              )}
              {editing ? (
                <Input label="Nhóm cơ" maxLength={200} value={muscle} onChangeText={setMuscle} editable={!busy} />
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={type.heading} accessibilityRole="header">Nhóm cơ</Text>
                  <View style={styles.groups}>
                    {groups.map(group => (
                      <Chip key={group} soft multiple label={group} selected={selected.includes(group)} disabled={busy}
                        style={[styles.group, width / fontScale < 300 && { flexBasis: "45%" }]} onPress={() => toggle(group)} />
                    ))}
                  </View>
                  {!muscle.trim() && <Text style={type.small}>Chọn ít nhất một nhóm cơ.</Text>}
                </View>
              )}
              <Input label="Ghi chú" multiline placeholder="Không bắt buộc" editable={!busy}
                value={note} maxLength={editing ? 2000 : 500} onChangeText={setNote} />
            </>
          )}
          {error && <Notice>{userMessage(error)}</Notice>}
          <Action big label={saveLabel()} tone="primary" busy={busy} disabled={!valid}
            onPress={risky && !confirm && !error ? () => setConfirm(true) : submit} />
          {confirm && !error && <Action label="Quay lại" disabled={busy} onPress={back} />}
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 6, padding: 16, borderRadius: 16 },
  times: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  time: { flexGrow: 1, flexBasis: 130 },
  clock: {
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60,
    borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12,
  },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  group: { flexGrow: 1, flexBasis: "22%", minHeight: 60, borderRadius: 14, paddingHorizontal: 4 },
});
