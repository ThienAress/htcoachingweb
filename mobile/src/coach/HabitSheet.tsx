import type { DailyHabit } from "@htcoaching/contracts";
import type { ReactNode } from "react";
import { View } from "react-native";
import { HabitEditor, type Definition } from "../journal/HabitEditor";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { Segments } from "../ui/Inputs";
import { BottomSheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { monday } from "../workouts/labels";
import { useKept } from "./formWork";
import { weekRange } from "./time";

export type HabitInput = Pick<Definition, "title" | "category"> & { description: string; daysOfWeek: number[]; dateKey: string };
type Props = {
  habit?: DailyHabit; today: string; busy: boolean; offline: boolean; failure: ReactNode;
  save: (input: HabitInput) => void; reset: () => void; remove: () => void; close: () => void;
};

/** HLV giao thói quen theo tuần, như trên web. Sửa thói quen của tuần cũ thì chuyển nó sang tuần đang chọn. */
export function HabitSheet({ habit, today, busy, offline, failure, save, reset, remove, close }: Props) {
  const weeks = { now: monday(today), next: shiftDateKey(monday(today), 7) };
  const [week, setWeek] = useKept<keyof typeof weeks>("week", habit?.schedule.startDateKey === weeks.next ? "next" : "now");
  const [touched, setTouched] = useKept("touched", false);
  function change() {
    reset();
    setTouched(true);
  }
  function submit({ title, description = "", category, schedule }: Definition) {
    save({ title, description, category, daysOfWeek: schedule.daysOfWeek, dateKey: weeks[week] });
  }
  return (
    // Chạm nhầm ra ngoài không làm mất phần đã nhập, muốn bỏ thì bấm Hủy.
    <BottomSheet label={habit ? "Sửa thói quen" : "Giao thói quen"} close={() => { if (!busy && !touched) close(); }}>
      <HabitEditor habit={habit} dateKey={weeks[week]} self disabled={busy} busy={busy} blocked={offline}
        heading={habit ? "Sửa thói quen" : "Giao thói quen"} action={habit ? "Lưu thay đổi" : "Giao cho khách"}
        save={submit} reset={change} cancel={close}>
        <View style={{ gap: 8 }}>
          <Text style={type.label}>Tuần áp dụng</Text>
          <Segments label="Tuần áp dụng" options={[["now", "Tuần này"], ["next", "Tuần sau"]]} value={week} disabled={busy}
            onChange={value => { change(); setWeek(value); }} />
          <Text style={type.small}>Từ {weekRange(weeks[week])}. Khách chỉ đánh dấu được ở những ngày bạn chọn.</Text>
        </View>
      </HabitEditor>
      {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để lưu thói quen.</Notice>}
      {failure}
      {habit && <Action label="Xóa thói quen" tone="danger" disabled={busy} onPress={remove} />}
    </BottomSheet>
  );
}
