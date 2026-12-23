import { useState } from "react";
import { View } from "react-native";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { dayTitle } from "../ui/dates";
import { BottomSheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { DayControls, WeekStrip } from "../ui/WeekStrip";
import { SheetTitle } from "./SheetTitle";

/** Chọn ngày ghi trên phiếu đo. Ngày trong tương lai bị khóa như trên web. */
export function MeasuredDay({ initial, today, close, pick }: {
  initial: string; today: string; close: () => void; pick: (dateKey: string) => void;
}) {
  const c = useTheme();
  const [dateKey, setDate] = useState(initial);
  const days = { dateKey, today, max: today, onChange: (day: string) => { if (day <= today) setDate(day); } };
  return (
    <BottomSheet label="Ngày đo" close={close} backdropColor={c.shade}>
      <SheetTitle title="Ngày đo" hint="Chọn đúng ngày ghi trên phiếu" closeLabel="Đóng chọn ngày đo" onClose={close} />
      <View style={{ marginHorizontal: -20 }}><WeekStrip {...days} plain /></View>
      <DayControls {...days} />
      <Text style={[type.heading, { textAlign: "center", color: c.text }]} accessibilityLiveRegion="polite">
        {dayTitle.format(new Date(dateKey + "T12:00:00+07:00"))}
      </Text>
      <Action big tone="primary" label="Chọn ngày này" onPress={() => pick(dateKey)} />
    </BottomSheet>
  );
}
