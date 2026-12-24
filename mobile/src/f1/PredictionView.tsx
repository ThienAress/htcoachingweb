import type { F1Prediction, F1PredictionStage, F1StageDesignState } from "@htcoaching/contracts";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Block, Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { Segments } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { ratings } from "./assessmentLabels";
import { weekDays } from "./designLabels";
import { measures, phaseNames } from "./reportLabels";
import { Facts, goalLabel, Hero } from "./ReportView";

/** Các số dự kiến HLV đã chỉnh, kèm số hệ thống đề xuất. */
export type Adjusted = F1StageDesignState["adjusted"];
const kilos = (value: number | null) => value === null ? "Chưa có" : amount(value) + " kg";

export function PredictionHero({ prediction: { stages, target, designed, laterStages } }: { prediction: F1Prediction }) {
  const [first] = stages;
  if (designed && first) return (
    <Hero lead="Lộ trình do HLV thiết kế" title={"Giai đoạn 1, " + amount(first.weeks) + " tuần"}
      text={laterStages ? undefined : "Giai đoạn 2 mở sau khi đánh giá cuối giai đoạn 1."} />
  );
  const weeks = stages.reduce((sum, stage) => sum + stage.weeks, 0);
  return <Hero lead="Lộ trình dự kiến" title={amount(weeks) + " tuần, " + stages.length + " giai đoạn"} text={target?.summary} />;
}

type Row = { label: string; unit: string; from: string; to: string; note: string };

/** Số đo dự kiến cuối giai đoạn so với lúc ban đầu. Khoảng ước tính luôn đi kèm để HLV không hứa một con số chắc chắn. */
function Results({ stage: { order, metrics, level }, start, adjusted }: { stage: F1PredictionStage; start: F1Prediction["level"]; adjusted: Adjusted }) {
  const rows: Row[] = metrics.map(({ key, now, expected, change, range }) => {
    const [label, unit] = measures[key];
    const own = adjusted.find(item => item.order === order && item.key === key);
    const moved = !change ? "Giữ nguyên" : (change < 0 ? "Giảm " : "Tăng ") + amount(Math.abs(change)) + unit;
    return {
      label, unit, from: now === null || now === expected ? "" : amount(now), to: amount(expected) + unit,
      note: own ? "HLV chỉnh" + (own.system === null ? "" : ", hệ thống đề xuất " + amount(own.system) + unit) : range && range.min !== range.max ? moved + ", khoảng " + amount(range.min) + " đến " + amount(range.max) + unit : moved,
    };
  });
  if (level) rows.push({ label: "Mức thể chất", unit: "", from: start && start !== level ? ratings[start].label : "", to: ratings[level].label, note: "" });
  return <MeasureRows rows={rows} />;
}

export function MeasureRows({ rows }: { rows: readonly Row[] }) {
  const c = useTheme();
  return (
    <View style={[styles.rows, { backgroundColor: c.muted }]}>
      {rows.map(({ label, unit, from, to, note }, index) => (
        <View key={label} accessible accessibilityLabel={label + ": " + (from ? "từ " + from + unit + " tới " : "") + to + (note ? ". " + note : "")}
          style={[styles.row, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
          <View style={styles.line}>
            <Text style={[type.body, { color: c.text }]}>{label}</Text>
            <View style={styles.values}>
              {!!from && <Text style={type.body}>{from}</Text>}
              {!!from && <Text style={type.body}>→</Text>}
              <Text style={[type.label, { color: c.text }]}>{to}</Text>
            </View>
          </View>
          {!!note && <Text style={type.small}>{note}</Text>}
        </View>
      ))}
    </View>
  );
}

export function Schedule({ schedule: { sessions, minutes, method, days, note } }: { schedule: NonNullable<F1PredictionStage["schedule"]> }) {
  const c = useTheme();
  const facts = [sessions + " buổi mỗi tuần", minutes ? amount(minutes) + " phút mỗi buổi" : "", method].filter(Boolean).join(", ");
  return (
    <Block title="Lịch tập mỗi tuần">
      <Text style={[type.body, { color: c.text }]}>{facts}</Text>
      <View style={styles.days}>
        {weekDays.map(([day], index) => (
          <View key={day} accessible accessibilityLabel={day + (days[index] ? ": buổi tập" : ": nghỉ")}
            style={[styles.day, { backgroundColor: days[index] ? c.tint : c.muted }]}>
            <Text style={[type.label, { color: days[index] ? c.onTint : c.secondary }]}>{day}</Text>
          </View>
        ))}
      </View>
      {!!note && <Text style={type.small}>{note}</Text>}
    </Block>
  );
}

/** `opened` là giai đoạn đã mở sau một lần đánh giá, số đo bắt đầu là số đo thực tế của lần đó. */
export function Stage({ stage, start, opened, designed, adjusted = [] }: {
  stage: F1PredictionStage; start: F1Prediction["level"]; opened?: boolean; designed?: boolean; adjusted?: Adjusted;
}) {
  const c = useTheme();
  return (
    <>
      <View style={{ gap: 6 }}>
        {designed && <WorkoutTag tone="assigned" label="HLV thiết kế" />}
        <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>{"Giai đoạn " + stage.order + ": " + phaseNames[stage.phase]}</Text>
        <Text style={type.label}>{amount(stage.weeks) + " tuần"}</Text>
        {!!stage.objective && <Text style={[type.body, { color: c.text }]}>{stage.objective}</Text>}
        {stage.order > 1 && !opened && <Text style={type.small}>Giai đoạn này mở sau khi bạn đánh giá cuối giai đoạn trước.</Text>}
      </View>
      {stage.schedule && <Schedule schedule={stage.schedule} />}
      {stage.metrics.length > 0 && <Block title="Số đo dự kiến cuối giai đoạn"><Results stage={stage} start={start} adjusted={adjusted} /></Block>}
      {stage.focus.length > 0 && <Block title="Trọng tâm chính"><Lines items={stage.focus} /></Block>}
      {stage.changes.length > 0 && <Block title="Thay đổi có thể thấy"><Lines items={stage.changes} /></Block>}
      {stage.exit.length > 0 && <Block title="Khi nào nên chuyển tiếp"><Lines items={stage.exit} /></Block>}
      {!!stage.reason && <Block title="Vì sao xếp như vậy"><Text style={[type.body, { color: c.text }]}>{stage.reason}</Text></Block>}
    </>
  );
}

export function PredictionView({ prediction, adjusted }: { prediction: F1Prediction; adjusted?: Adjusted }) {
  const c = useTheme();
  const { stages, target, goal, weightKg, level, designed } = prediction;
  const [chosen, choose] = useState("0");
  const stage = stages[Number(chosen)] ?? stages[0];
  return (
    <>
      {!designed && (
        <Facts facts={[
          ["Mục tiêu chính", goalLabel(goal)], ["Cân nặng hiện tại", kilos(weightKg)],
          ["Cân nặng mong muốn", kilos(target?.weightKg ?? null)], ["Thời gian mong muốn", target?.timeframe || "Chưa có"],
        ]} />
      )}
      {target && target.percent !== null && (
        <View style={{ gap: 6 }}>
          <View style={styles.line}>
            <Text style={[type.body, { color: c.text }]}>Mức đạt cuối lộ trình</Text>
            <Text style={[type.label, { color: c.text }]}>{amount(target.percent) + "%"}</Text>
          </View>
          <Meter label="Mức đạt cuối lộ trình" percent={target.percent} />
        </View>
      )}
      {stages.length > 1 && (
        <Segments label="Chọn giai đoạn" value={chosen} onChange={choose}
          options={stages.map(({ order }, index) => [String(index), "Giai đoạn " + order] as const)} />
      )}
      {stage && <Stage stage={stage} start={level} designed={designed} adjusted={adjusted} />}
    </>
  );
}

const styles = StyleSheet.create({
  rows: { borderRadius: 18, paddingHorizontal: 16 },
  row: { paddingVertical: 12, gap: 2 },
  line: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  values: { flexDirection: "row", flexWrap: "wrap", columnGap: 6 },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  day: { minWidth: 40, minHeight: 40, borderRadius: 12, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
