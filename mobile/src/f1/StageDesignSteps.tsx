import { f1StageLimits, type F1StageDesign, type F1StageSuggestion } from "@htcoaching/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Choices, Problem, Section } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { AmountRow } from "./AmountRow";
import { nudge, sessionsOf, type DesignWork, type Metric } from "./designForm";
import { phaseGuides, splits, weekDays } from "./designLabels";
import { RadioMark } from "./RadioMark";
import { measures, phaseNames } from "./reportLabels";
import type { Problems } from "./stageForm";

export type DesignStepProps = {
  work: DesignWork; problems: Problems; disabled: boolean; suggestion: UseQueryResult<F1StageSuggestion>; change: (part: Partial<F1StageDesign>) => void;
};
const phases = Object.keys(phaseNames) as F1StageDesign["phase"][];
const { weeks: [minWeeks, maxWeeks], minutes: [minMinutes, maxMinutes], text, note, method } = f1StageLimits;

export function PhaseStep({ work: { values, suggested, systemWeeks }, disabled, suggestion: { data }, change }: DesignStepProps) {
  const c = useTheme();
  const { weeks, objective, phase } = values;
  const ready = data?.phase === phase && data.objective ? data.objective : "";
  return (
    <>
      <Section title="Giai đoạn NASM">
        <View accessibilityRole="radiogroup" accessibilityLabel="Giai đoạn NASM" style={[styles.list, { backgroundColor: c.muted }]}>
          {phases.map((key, index) => {
            const selected = key === phase;
            const best = key === suggested;
            return (
              <Pressable key={key} accessibilityRole="radio" accessibilityLabel={(index + 1) + ". " + phaseNames[key] + (best ? ", hệ thống đề xuất" : "")}
                accessibilityHint={phaseGuides[key]} accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={() => change({ phase: key })}
                style={({ pressed }) => [styles.phase, index > 0 && { borderTopWidth: 1, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
                <View style={styles.name}>
                  <Text style={[type.label, { flex: 1, color: c.text }]}>{index + 1}. {phaseNames[key]}</Text>
                  <RadioMark selected={selected} />
                </View>
                {best && <WorkoutTag tone="assigned" label="Hệ thống đề xuất" />}
                {selected && <Text style={[type.body, { paddingRight: 36 }]}>{phaseGuides[key]}</Text>}
              </Pressable>
            );
          })}
        </View>
      </Section>
      <AmountRow label="Số tuần" hint={"Từ " + minWeeks + " đến " + maxWeeks + " tuần"} value={String(weeks)} unit="tuần"
        down={disabled || weeks <= minWeeks ? undefined : () => change({ weeks: weeks - 1 })} up={disabled || weeks >= maxWeeks ? undefined : () => change({ weeks: weeks + 1 })}>
        {systemWeeks !== null && (
          <Text style={type.small}>Hệ thống đề xuất {amount(systemWeeks)} tuần, còn giai đoạn HLV thiết kế dài ít nhất {minWeeks} tuần.</Text>
        )}
      </AmountRow>
      <View style={{ gap: 6 }}>
        <Input label="Mục tiêu giai đoạn" value={objective} maxLength={text} multiline editable={!disabled} onChangeText={value => change({ objective: value })} />
        {!!ready && (ready === objective ? <Text style={type.small}>Đã điền sẵn gợi ý của hệ thống, sửa thoải mái.</Text>
          : <Action tone="link" label="Dùng gợi ý của hệ thống" disabled={disabled} style={{ alignSelf: "flex-start" }} onPress={() => change({ objective: ready })} />)}
      </View>
    </>
  );
}

export function ScheduleStep({ work: { values }, problems, disabled, change }: DesignStepProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { days, minutes, split } = values;
  const narrow = width / fontScale < 340;
  return (
    <>
      <Section title={sessionsOf(values) + " buổi mỗi tuần"} hint="Bấm từng ngày để chọn buổi tập hoặc nghỉ.">
        <View accessibilityLabel="Các ngày tập trong tuần" style={[styles.days, narrow && { flexWrap: "wrap" }]}>
          {weekDays.map(([short, full], index) => {
            const on = !!days[index];
            return (
              <Pressable key={short} accessibilityRole="checkbox" accessibilityLabel={full} accessibilityState={{ checked: on, disabled }} disabled={disabled}
                onPress={() => change({ days: days.map((day, at) => at === index ? !day : day) })}
                style={({ pressed }) => [styles.day, narrow ? { flexBasis: "22%" } : { flexBasis: 0 }, { backgroundColor: on ? c.primary : c.muted }, pressed && { opacity: 0.7 }]}>
                <Text style={[type.label, { color: on ? c.onPrimary : c.secondary }]}>{short}</Text>
              </Pressable>
            );
          })}
        </View>
        <Problem>{problems.days}</Problem>
      </Section>
      <AmountRow label="Mỗi buổi" hint={"Từ " + minMinutes + " đến " + maxMinutes + " phút"} value={String(minutes)} unit="phút"
        down={disabled || minutes <= minMinutes ? undefined : () => change({ minutes: Math.max(minMinutes, Math.ceil(minutes / 15) * 15 - 15) })}
        up={disabled || minutes >= maxMinutes ? undefined : () => change({ minutes: Math.min(maxMinutes, Math.floor(minutes / 15) * 15 + 15) })} />
      <View style={{ gap: 8 }}>
        <Choices title="Phương pháp tập luyện" options={splits} value={split} disabled={disabled} onChange={value => change({ split: value })} />
        {split === "custom" && (
          <Input hideLabel label="Tên phương pháp tập luyện" placeholder="Ví dụ: Upper / Lower / Cardio" value={values.method} maxLength={method}
            editable={!disabled} onChangeText={value => change({ method: value })} boxStyle={!!problems.method && { borderColor: c.danger }} />
        )}
        <Problem>{problems.method}</Problem>
      </View>
      <Input label="Ghi chú" placeholder="Ví dụ: ngày nghỉ đi bộ nhẹ 20 phút" value={values.note} maxLength={note} multiline editable={!disabled} style={{ minHeight: 68 }}
        onChangeText={value => change({ note: value })} />
    </>
  );
}

export function NumbersStep({ work: { values: { overrides } }, disabled, suggestion, change }: DesignStepProps) {
  const set = (key: Metric, value: number | null) => change({ overrides: { ...overrides, [key]: value } });
  return (
    <>
      <Section title="Số dự kiến cuối giai đoạn" hint="Hệ thống tính theo số tuần và lịch tập. Bấm cộng trừ nếu bạn thấy khác.">
        <QueryContent query={suggestion} loading="Đang tính số dự kiến…">
          {({ metrics }) => {
            const rows = metrics.filter(({ key, expected }) => expected !== null || overrides[key] !== null);
            if (!rows.length) return <Text style={type.body}>Khách chưa có số đo nào để hệ thống tính. Bạn vẫn lưu được giai đoạn này.</Text>;
            return rows.map(({ key, now, expected }, index) => {
              const [label, unit] = measures[key];
              const own = overrides[key];
              const value = own ?? expected!;
              const move = (way: 1 | -1) => {
                const next = nudge(key, value, way);
                return disabled || next === value ? undefined : () => set(key, next === expected ? null : next);
              };
              return (
                <AmountRow key={key} divider={index > 0} label={label} hint={now === null ? "Chưa đo lúc ban đầu" : "Ban đầu " + amount(now) + unit}
                  value={amount(value)} unit={unit.trim()} changed={own !== null} down={move(-1)} up={move(1)}>
                  {own !== null && (
                    <View style={styles.own}>
                      <Text style={[type.small, { flexShrink: 1 }]}>HLV chỉnh. {expected !== null && "Hệ thống đề xuất " + amount(expected) + unit}</Text>
                      <Action tone="link" small label="Khôi phục" accessibilityLabel={"Khôi phục " + label.toLowerCase()} disabled={disabled} onPress={() => set(key, null)} />
                    </View>
                  )}
                </AmountRow>
              );
            });
          }}
        </QueryContent>
      </Section>
      <Text style={type.small}>Đây là ước tính tham khảo. Kết quả thật phụ thuộc vào tập luyện, ăn uống, giấc ngủ và cơ địa.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: 20, paddingHorizontal: 16 },
  phase: { justifyContent: "center", gap: 4, minHeight: 56, paddingVertical: 14 },
  name: { flexDirection: "row", alignItems: "center", gap: 12 },
  days: { flexDirection: "row", gap: 5 },
  day: { flexGrow: 1, minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  own: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12 },
});
