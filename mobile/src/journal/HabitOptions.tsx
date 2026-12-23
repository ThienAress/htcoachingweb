import type { DailyHabit } from "@htcoaching/contracts";
import { useState } from "react";
import { View } from "react-native";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { scheduleText } from "./schedule";
import { Text } from "../ui/Text";

type Props = {
  habit: DailyHabit; self: boolean; disabled: boolean; markDisabled: boolean; needsReason: boolean; pending: boolean;
  skip: () => void; edit: () => void; setStatus: (status: DailyHabit["status"]) => void; close: () => void;
};

export function HabitOptions({
  habit, self, disabled, markDisabled, needsReason, pending, skip, edit, setStatus, close,
}: Props) {
  const [archiving, setArchiving] = useState(false);
  const { title, description, completion } = habit;
  const paused = habit.status === "paused";
  const control = paused ? "Tiếp tục" : "Tạm dừng";
  const source = habit.createdByRole === "trainer" ? "HLV giao cho bạn"
    : self ? "Bạn tự tạo" : habit.visibility === "private" ? "Bạn tự tạo, chỉ mình bạn thấy" : "Bạn tự tạo, HLV cũng thấy";
  if (archiving) {
    return (
      <>
        <Text style={type.title} accessibilityRole="header">Lưu trữ “{title}”?</Text>
        <Text style={type.body}>Bạn sẽ không thể bật lại thói quen này.</Text>
        <Action big label="Xác nhận lưu trữ" tone="danger" disabled={disabled} busy={pending}
          onPress={() => setStatus("archived")} />
        <Action label="Hủy" disabled={pending} onPress={() => setArchiving(false)} />
      </>
    );
  }
  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={type.title} accessibilityRole="header">{title}</Text>
        <Text style={type.small}>{scheduleText(habit.schedule.daysOfWeek)}. {source}.</Text>
        {!!description && <Text style={type.body}>{description}</Text>}
      </View>
      {!paused && habit.scheduledToday && (
        <>
          <Action label="Bỏ qua hôm nay" accessibilityLabel={"Bỏ qua, " + title} onPress={skip}
            disabled={markDisabled || completion === "skipped"} />
          {needsReason && <Text style={type.small}>Nhập lý do chỉnh sửa ở phần Thói quen trước khi đánh dấu.</Text>}
        </>
      )}
      {habit.createdByRole === "user" && (
        <>
          {!paused && <Action label="Sửa" accessibilityLabel={"Sửa " + title} disabled={disabled} onPress={edit} />}
          <Action label={control} accessibilityLabel={control + " " + title} disabled={disabled} busy={pending}
            onPress={() => setStatus(paused ? "active" : "paused")} />
          <Action label="Lưu trữ" accessibilityLabel={"Lưu trữ " + title} tone="danger" disabled={disabled}
            onPress={() => setArchiving(true)} />
        </>
      )}
      <Action tone="link" label="Đóng" accessibilityLabel="Đóng tùy chọn" disabled={pending} onPress={close} />
    </>
  );
}
