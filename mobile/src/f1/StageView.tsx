import type { F1PhaseReview } from "@htcoaching/contracts";
import { StyleSheet, View } from "react-native";
import { Block, Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { shortDate } from "../ui/dates";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { TimeWarning } from "../workouts/TimeWarning";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { MeasureRows, Stage } from "./PredictionView";
import { measures, phaseNames } from "./reportLabels";
import { Hero } from "./ReportView";
import { outcomes, partLabels } from "./stageLabels";

export const StageHero = ({ review: { order, score, phase } }: { review: F1PhaseReview }) =>
  <Hero lead={"Kết quả giai đoạn " + order} title={"Hoàn thành " + amount(score) + "%"} text={phaseNames[phase]} />;

/** Kết quả một giai đoạn: chấm theo từng phần, số đo thực tế so với dự kiến, và giai đoạn kế tiếp nếu đã mở. */
export function StageView({ review }: { review: F1PhaseReview }) {
  const c = useTheme();
  const { decision, parts, warnings, safetyNote, measures: rows, gaps, to80, to90, next, measuredOn, weeks } = review;
  const missing = to80 > 0 ? "Còn thiếu " + amount(to80) + "% để chuyển giai đoạn" : "Còn thiếu " + amount(to90) + "% để đạt mức tốt (90%)";
  return (
    <>
      <View style={{ gap: 8 }}>
        <WorkoutTag {...outcomes[decision]} />
        <Text style={type.small}>Đo ngày {shortDate.format(new Date(measuredOn + "T12:00:00+07:00"))}, sau {amount(weeks)} tuần. Từ 80% thì chuyển giai đoạn,
          từ 60% thì kéo dài thêm, dưới 60% thì lặp lại.</Text>
      </View>
      {warnings.map(text => <TimeWarning key={text}>{text}</TimeWarning>)}
      {!!safetyNote && <Block title="Ghi chú an toàn"><Text style={[type.body, { color: c.text }]}>{safetyNote}</Text></Block>}
      <Block title="Điểm từng phần">
        {parts.map(({ key, points, max }) => (
          <View key={key} style={{ gap: 6 }}>
            <View style={styles.line}>
              <Text style={[type.body, { color: c.text }]}>{partLabels[key]}</Text>
              <Text style={[type.label, { color: c.text }]}>{points === null || !max ? "Không tính" : amount(points) + "/" + max}</Text>
            </View>
            <Meter label={"Điểm " + partLabels[key].toLowerCase()} percent={points === null || !max ? null : points / max * 100} />
          </View>
        ))}
      </Block>
      <Block title="Số đo thực tế">
        <MeasureRows rows={rows.map(({ key, start, expected, actual }) => {
          const [label, unit] = measures[key];
          return {
            label, unit, from: start === null || start === actual ? "" : amount(start), to: amount(actual!) + unit,
            note: expected === null ? "" : "Dự kiến " + amount(expected) + unit,
          };
        })} />
      </Block>
      {gaps.length > 0 && to90 > 0 && (
        <Block title={missing}><Lines items={gaps.map(({ text, points }) => text + " (thêm " + amount(points) + "%)")} /></Block>
      )}
      {next && (
        <>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <Stage stage={next.stage} start={null} opened />
          {!!next.stage.summary && <Text style={type.small}>{next.stage.summary}</Text>}
          {next.carry.length > 0 && <Block title="Việc cần làm tiếp từ giai đoạn trước"><Lines items={next.carry} /></Block>}
          {next.designed && <Text style={type.small}>Giai đoạn này do bạn tự thiết kế trên web.</Text>}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({ line: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 } });
