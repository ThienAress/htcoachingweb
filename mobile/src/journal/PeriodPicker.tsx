import type { WeeklyPeriod } from "@htcoaching/contracts";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { Chip } from "../ui/Inputs";
import { BottomSheet } from "../ui/Surfaces";
import { dayMonth, monthOf } from "./weekly";
import { Text } from "../ui/Text";

export function PeriodPicker({ periods, value, close, onChange }: {
  periods: WeeklyPeriod[]; value: string; close: () => void; onChange: (key: string) => void;
}) {
  const months = [...new Set(periods.map(item => monthOf(item.startDateKey)))].reverse();
  const opened = monthOf(value);
  const [month, setMonth] = useState(months.includes(opened) ? opened : months[0]);
  return (
    <BottomSheet label="Chọn tuần" close={close}>
      <Text style={type.title} accessibilityRole="header">Chọn tuần</Text>
      {months.length > 1 && (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Tháng">
          {months.map(item => (
            <Chip key={item} soft label={"Tháng " + item.slice(5).replace(/^0/, "") + "/" + item.slice(0, 4)}
              selected={item === month} onPress={() => setMonth(item)} />
          ))}
        </View>
      )}
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Tuần">
        {periods.filter(item => monthOf(item.startDateKey) === month).map(period => {
          const range = dayMonth(period.rangeStartDateKey) + " – " + dayMonth(period.endDateKey);
          return (
            <Chip key={period.startDateKey} soft label={"Tuần " + period.index + ": " + range} style={styles.week}
              accessibilityLabel={"Tuần " + period.index + ", " + range} selected={value === period.startDateKey}
              onPress={() => { close(); onChange(period.startDateKey); }} />
          );
        })}
      </View>
      <Action tone="link" label="Đóng" accessibilityLabel="Đóng chọn tuần" onPress={close} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  week: { alignItems: "flex-start", borderRadius: 14, minHeight: 52 },
});
