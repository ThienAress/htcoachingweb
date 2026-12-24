import { f1Metrics, type F1Metric } from "@htcoaching/contracts";
import { View } from "react-native";
import { Choices, Marks, Problem, Section } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { Input } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { metricGrade, metricSteps, missingParts, overallGrade, type AssessmentStep, type AssessmentValues, type AssessmentWork } from "./assessmentForm";
import { metricLabels, postures, ratings, squatViews } from "./assessmentLabels";
import { TestCard } from "./TestCard";

export type StepProps = {
  work: AssessmentWork; disabled: boolean; checked: boolean; change: (part: Partial<AssessmentValues>) => void; go: (step: AssessmentStep) => void;
};
type PostureKey = keyof typeof postures;

export function PostureStep({ work: { values: { posture } }, disabled, change }: StepProps) {
  return (
    <Section title="Đánh giá tư thế tĩnh" hint="Khách đứng tự nhiên, nhìn tư thế nền trước khi xem chuyển động.">
      {(Object.keys(postures) as PostureKey[]).map(key => (
        <Choices<string> key={key} title={postures[key][0]} options={postures[key][1]} value={posture[key]} disabled={disabled}
          onChange={value => change({ posture: { ...posture, [key]: value } })} />
      ))}
    </Section>
  );
}

type View3 = keyof typeof squatViews;
export function SquatStep({ work: { values: { squat } }, disabled, change }: StepProps) {
  return (
    <>
      {(Object.keys(squatViews) as View3[]).map(key => {
        const { title, hint, options } = squatViews[key];
        const { normal, signs } = squat[key];
        return (
          <Section key={key} title={title} hint={hint}>
            <Marks<string> title="Biểu hiện thấy được" options={[...options, ["normal", "Không có biểu hiện sai"]]} disabled={disabled}
              value={normal ? ["normal"] : signs} onChange={next => {
                // Chọn "không có" thì bỏ các lỗi, chọn một lỗi thì bỏ "không có".
                const none = next.includes("normal") && !normal;
                change({ squat: { ...squat, [key]: { normal: none, signs: none ? [] : next.filter(sign => sign !== "normal") } } });
              }} />
          </Section>
        );
      })}
    </>
  );
}

function Tests({ work, disabled, change, metrics }: StepProps & { metrics: readonly F1Metric[] }) {
  return metrics.map(metric => (
    <TestCard key={metric} work={work} metric={metric} disabled={disabled} change={part => change({
      metrics: { ...work.values.metrics, [metric]: { ...work.values.metrics[metric], ...part } },
    })} />
  ));
}

export function StrengthStep(props: StepProps) {
  const c = useTheme();
  const { warnings } = props.work.sheet;
  return (
    <>
      <Section title="Sức mạnh (Strength)" hint="Mỗi mục chọn từ 1 đến 3 bài, hệ thống tự chấm điểm.">
        {warnings.length > 0 && (
          <View style={{ borderRadius: 18, padding: 16, gap: 8, backgroundColor: c.warningBg }}>
            <Text style={[type.label, { color: c.text }]}>Lưu ý khi chọn bài</Text>
            {warnings.map(text => <Text key={text} style={[type.body, { color: c.text }]}>{text}</Text>)}
          </View>
        )}
      </Section>
      <Tests {...props} metrics={metricSteps[3]} />
    </>
  );
}

export function EnduranceStep(props: StepProps) {
  return (
    <>
      <Section title="Sức bền (Endurance)" hint="Đánh giá sức bền cơ bắp và khả năng giữ tư thế.">{null}</Section>
      <Tests {...props} metrics={metricSteps[4]} />
    </>
  );
}

export function CardioStep(props: StepProps) {
  const { restingHeartRate } = props.work.sheet;
  return (
    <>
      <Section title="Tim mạch (Cardio)" hint={restingHeartRate ? "Nhịp tim nghỉ lấy từ khảo sát: " + amount(restingHeartRate) + " lần/phút."
        : "Khảo sát chưa có nhịp tim nghỉ. Có thể bổ sung ở khảo sát."}>{null}</Section>
      <Tests {...props} metrics={metricSteps[5]} />
    </>
  );
}

export function SummaryStep({ work, disabled, checked, change, go }: StepProps) {
  const c = useTheme();
  const missing = missingParts(work);
  const overall = overallGrade(work);
  return (
    <>
      <Section title="Tổng kết">
        <View style={{ borderRadius: 20, backgroundColor: c.muted }}>
          <ListRow title="Mức thể chất chung" hint={missing.length ? "Tạm tính, còn thiếu kết quả" : "Hệ thống tự tính"} trailing={overall ? <WorkoutTag inline {...ratings[overall]} />
            : <Text style={type.small}>Chưa đủ dữ liệu</Text>} />
          {f1Metrics.map(metric => {
            const { score, level } = metricGrade(work, metric);
            return (
              <ListRow key={metric} divider title={metricLabels[metric]} hint={score === null ? undefined : amount(score) + "/10 điểm"}
                trailing={level ? <WorkoutTag inline {...ratings[level]} /> : <Text style={type.small}>Chưa có</Text>} />
            );
          })}
        </View>
      </Section>
      {missing.length > 0 && (
        <Section title="Còn thiếu" hint="Chạm để mở đúng bước cần nhập.">
          <View style={{ borderRadius: 20, backgroundColor: c.warningBg }}>
            {missing.map(({ step, text }, index) => <ListRow key={text} divider={index > 0} title={text} disabled={disabled} onPress={() => go(step)} />)}
          </View>
        </Section>
      )}
      <View style={{ gap: 4 }}>
        <Input label="Ghi chú tổng hợp" placeholder="Điểm mạnh, điểm yếu, bài nên ưu tiên, hạn chế hiện tại" value={work.values.notes} multiline
          maxLength={2000} editable={!disabled} wrong={checked && !work.values.notes.trim()} style={{ minHeight: 100 }} onChangeText={notes => change({ notes })} />
        <Problem>{checked && !work.values.notes.trim() ? "Vui lòng nhập ghi chú tổng hợp." : undefined}</Problem>
      </View>
    </>
  );
}
