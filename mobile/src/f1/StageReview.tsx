import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { MeasuredDay } from "../coach/MeasuredDay";
import { numberValue } from "../journal/numbers";
import { Choices, Marks, NumberGrid, Problem, Section } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { dayTitle } from "../ui/dates";
import { Input, Toggle } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { metricLabels, ratings, tierLabels } from "./assessmentLabels";
import {
  retestFields, retestLevel, retestNumbers, retestProblems, retestValues, reviewNumbers, reviewProblems, toReview,
  type Problems, type RetestDraft, type RetestNumber, type ReviewNumber, type ReviewValues, type ReviewWork,
} from "./stageForm";
import { checkResults, oldSigns, qualities, reviewSteps, signLabel, signViews } from "./stageLabels";
import { StepForm } from "./StepForm";
import { useF1Work } from "./work";

type StepProps = { work: ReviewWork; problems: Problems; disabled: boolean; change: (part: Partial<ReviewValues>) => void };
const measureNames = ["weightKg", "waistCm", "hipCm", "bodyFatPercent", "restingHeartRate"] as const;
const swap = <T,>(items: readonly T[], at: number, value: T) => items.map((item, index) => index === at ? value : item);

const Numbers = ({ work: { values }, problems, disabled, change, names }: StepProps & { names: readonly ReviewNumber[] }) => (
  <NumberGrid<ReviewNumber> fields={reviewNumbers} names={names}
    form={{ values, problems: problems as Partial<Record<ReviewNumber, string>>, disabled, change }} />
);

function MeasureStep(props: StepProps) {
  const c = useTheme();
  const { work: { form: { start, heightCm }, values }, disabled, change } = props;
  const today = useVietnamToday();
  const [choosing, setChoosing] = useState(false);
  const before = measureNames.flatMap(key => start[key] === null ? []
    : [reviewNumbers[key].label.toLowerCase() + " " + amount(start[key]) + (key === "bodyFatPercent" ? "" : " ") + reviewNumbers[key].unit]);
  const weight = numberValue(values.weightKg) || 0;
  return (
    <Section title="Chỉ số đo lại" hint="Cân nặng là bắt buộc. Đo được mục nào thì ghi mục đó.">
      <View style={{ borderRadius: 18, backgroundColor: c.muted }}>
        <ListRow title="Ngày đo" hint={dayTitle.format(new Date(values.measuredOn + "T12:00:00+07:00"))} label="Chọn ngày đo" disabled={disabled}
          onPress={() => setChoosing(true)} />
      </View>
      <Numbers {...props} names={measureNames} />
      {before.length > 0 && <Text style={type.small}>Đầu giai đoạn: {before.join(", ")}.</Text>}
      {!!heightCm && !!weight && <Text style={type.small}>BMI hiện tại: {amount(Math.round(weight / (heightCm / 100) ** 2 * 10) / 10)}</Text>}
      {choosing && (
        <MeasuredDay initial={values.measuredOn} today={today} close={() => setChoosing(false)}
          pick={measuredOn => { change({ measuredOn }); setChoosing(false); }} />
      )}
    </Section>
  );
}

function AdherenceStep(props: StepProps) {
  const { work: { form, values }, problems, disabled, change } = props;
  return (
    <>
      <Section title="Mức tuân thủ" hint={"Kế hoạch là " + form.planned + " buổi trong " + amount(form.weeks) + " tuần. Sửa lại nếu thực tế khác."}>
        <Numbers {...props} names={["planned", "completed"]} />
        <Choices title="Ăn uống theo hướng dẫn" options={qualities} value={values.nutrition} disabled={disabled} problem={problems.nutrition}
          onChange={nutrition => change({ nutrition })} />
        <Choices title="Giấc ngủ" options={qualities} value={values.sleep} disabled={disabled} problem={problems.sleep} onChange={sleep => change({ sleep })} />
      </Section>
      {form.checks.length > 0 && (
        <Section title="Lời khuyên của giai đoạn" hint="Khách làm được tới đâu?">
          {form.checks.map(({ text }, index) => (
            <Choices key={text} title={text} options={checkResults} value={values.checks[index]!} disabled={disabled} problem={problems["check" + index]}
              onChange={status => change({ checks: swap(values.checks, index, status) })} />
          ))}
        </Section>
      )}
    </>
  );
}

function RetestCard({ item, draft, problem, disabled, change }: {
  item: ReviewWork["form"]["retests"][number]; draft: RetestDraft; problem?: string; disabled: boolean; change: (part: Partial<RetestDraft>) => void;
}) {
  const c = useTheme();
  const { name, tier, kind, before } = item;
  const level = retestLevel(item, draft);
  const units = { reps: " lần", time: " giây", minutes: " phút", drop: " nhịp giảm sau 1 phút", manual: "" };
  const last = [
    before.sets && before.value ? before.sets + " hiệp, mỗi hiệp " + amount(before.value) + units[kind] : before.value ? amount(before.value) + units[kind] : "",
    before.level ? "mức " + ratings[before.level].label.toLowerCase() : "",
  ].filter(Boolean).join(", ");
  return (
    <View style={[styles.test, { borderColor: c.border }]}>
      <View>
        <Text style={[type.label, { color: c.text }]}>{name}</Text>
        <Text style={type.small}>{metricLabels[item.metric]}{tier && ", " + tierLabels[tier].toLowerCase()}</Text>
        {!!last && <Text style={type.small}>Lần trước: {last}</Text>}
      </View>
      {kind === "manual" ? (
        <Choices title={"Mức hiện tại của " + name} options={Object.entries(ratings).map(([key, { label }]) => [key, label] as const)} value={draft.level}
          disabled={disabled} onChange={next => change({ level: next as RetestDraft["level"] })} />
      ) : (
        <NumberGrid<RetestNumber> fields={retestNumbers} names={retestFields(item)} form={{
          values: retestValues(draft), problems: retestProblems(item, draft), disabled,
          change: part => {
            const [[key, value]] = Object.entries(part) as [[RetestNumber, string]];
            change({ [key === "sets" ? "sets" : "value"]: value });
          },
        }} />
      )}
      {level && kind !== "manual" && <WorkoutTag tone={ratings[level].tone} label={"Mức " + ratings[level].label.toLowerCase()} />}
      <Problem>{problem}</Problem>
    </View>
  );
}

function RetestStep({ work: { form, values }, problems, disabled, change }: StepProps) {
  return (
    <Section title="Test lại các bài" hint={form.retests.length ? "Bài nào khách chưa test lại thì để trống, bài đó không tính điểm." : "Giai đoạn này không có bài cần test lại."}>
      {form.retests.map((item, index) => (
        <RetestCard key={item.metric + item.name} item={item} draft={values.retests[index]!} problem={problems["retest" + index]} disabled={disabled}
          change={part => change({ retests: swap(values.retests, index, { ...values.retests[index]!, ...part }) })} />
      ))}
    </Section>
  );
}

const flags = [["newPain", "Khách có đau mới không?"], ["newInjury", "Khách có chấn thương mới không?"], ["warningSigns", "Có dấu hiệu cảnh báo không?"]] as const;
function SquatStep({ work: { form, values }, disabled, change }: StepProps) {
  const c = useTheme();
  const known = form.squat.filter(({ status }) => status !== "new");
  return (
    <>
      <Section title="Overhead Squat" hint={known.length ? "Kiểm lại các biểu hiện sai của lần trước." : "Lần trước không có biểu hiện sai."}>
        {known.map((sign, index) => (
          <Choices key={sign.view + sign.key} title={"Kiểm lại: " + signLabel(sign)} options={oldSigns} value={values.oldSigns[index]!} disabled={disabled}
            onChange={status => change({ oldSigns: swap(values.oldSigns, index, status) })} />
        ))}
        <Text style={type.body}>Có biểu hiện mới thì chọn thêm ở dưới.</Text>
        {signViews.map(({ view, title, options }) => {
          const old = known.filter(sign => sign.view === view).map(signLabel);
          const added = values.newSigns.filter(sign => sign.view === view).map(({ label }) => label);
          const labels = [...new Set([...options.map(([, label]) => label), ...added])].filter(label => !old.includes(label));
          return (
            <Marks key={view} title={title} options={labels.map(label => [label, label] as const)} value={added} disabled={disabled}
              onChange={next => change({ newSigns: [...values.newSigns.filter(sign => sign.view !== view), ...next.map(label => ({ view, label }))] })} />
          );
        })}
      </Section>
      <Section title="An toàn" hint="Có một mục thì hệ thống giữ giai đoạn hiện tại để bạn xem lại.">
        {flags.map(([name, title]) => (
          <View key={name} style={{ borderRadius: 18, backgroundColor: c.muted }}>
            <ListRow title={title} trailing={(
              <Toggle accessibilityLabel={title} value={values[name]} disabled={disabled} onValueChange={value => change({ [name]: value })} />
            )} />
          </View>
        ))}
        <Input label="Ghi chú an toàn" placeholder="Ví dụ: đau gối phải khi squat sâu" value={values.note} maxLength={200} multiline editable={!disabled}
          style={{ minHeight: 68 }} onChangeText={note => change({ note })} />
      </Section>
    </>
  );
}

const views = [MeasureStep, AdherenceStep, RetestStep, SquatStep];

/** Phiếu đánh giá cuối giai đoạn. Điểm, mức và giai đoạn kế tiếp do máy chủ tính khi lưu, cùng cách tính với web. */
export function StageReview({ work, close }: { work: ReviewWork; close: (message?: string) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const { id, step, form, values, initial } = work;
  const StepView = views[step - 1]!;
  return (
    <StepForm title={"Đánh giá giai đoạn " + form.order} label="Các bước đánh giá giai đoạn" steps={reviewSteps} step={step}
      go={next => setWork({ stageReview: { ...work, step: next } })} dirty={JSON.stringify(values) !== JSON.stringify(initial)}
      check={at => reviewProblems(work, at)} close={() => close()} saveLabel={form.saved ? "Cập nhật kết quả" : "Lưu và chấm điểm"}
      send={async () => {
        await f1Customers.savePhaseReview(id, form.order, toReview(work));
        close("Đã lưu kết quả giai đoạn " + form.order + ".");
      }}>
      {({ problems, disabled, touch }) => (
        <StepView work={work} problems={problems} disabled={disabled} change={part => {
          touch();
          setWork({ stageReview: { ...work, values: { ...values, ...part } } });
        }} />
      )}
    </StepForm>
  );
}

const styles = StyleSheet.create({ test: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 } });
