import { View, useWindowDimensions } from "react-native";
import { numberValue } from "../journal/numbers";
import { Choices, Marks, NumberGrid, Problem, Section } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { Input, Stepper, Toggle } from "../ui/Inputs";
import { ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { experiences, genders, goals, stressLevels, warningSigns, workLevels } from "./labels";
import { surveyNumbers, type SurveyForm, type SurveyNumber, type SurveyValues } from "./surveyForm";

type Step = { form: SurveyForm };
type TextKey = { [K in keyof SurveyValues]: SurveyValues[K] extends string ? K : never }[keyof SurveyValues];
type FlagKey = { [K in keyof SurveyValues]: SurveyValues[K] extends boolean ? K : never }[keyof SurveyValues];

function Field({ form: { values, problems, disabled, change }, name, label, placeholder, max, lines, keyboard }: Step & {
  name: TextKey; label: string; placeholder?: string; max: number; lines?: boolean; keyboard?: "phone-pad" | "email-address" | "number-pad";
}) {
  return (
    <View style={{ gap: 4 }}>
      <Input label={label} placeholder={placeholder} value={values[name]} maxLength={max} multiline={lines} editable={!disabled}
        wrong={!!problems[name]} keyboardType={keyboard} autoCapitalize={keyboard ? "none" : undefined} autoCorrect={!keyboard}
        style={lines && { minHeight: 68 }} onChangeText={text => change({ [name]: text })} />
      <Problem>{problems[name]}</Problem>
    </View>
  );
}

function Flag({ form: { values, problems, disabled, change }, name, title, hint }: Step & { name: FlagKey; title: string; hint?: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ borderRadius: 18, backgroundColor: c.muted }}>
        <ListRow title={title} hint={hint} trailing={(
          <Toggle accessibilityLabel={title} value={values[name]} disabled={disabled} onValueChange={value => change({ [name]: value })} />
        )} />
      </View>
      <Problem>{problems[name]}</Problem>
    </View>
  );
}

const Numbers = ({ form, names }: Step & { names: readonly SurveyNumber[] }) =>
  <NumberGrid<SurveyNumber> form={form} fields={surveyNumbers} names={names} />;

function InfoStep({ form }: Step) {
  const { values, problems, disabled, change } = form;
  return (
    <Section title="Thông tin khách hàng">
      <Field form={form} name="fullName" label="Họ và tên" max={80} />
      <Field form={form} name="age" label="Tuổi" max={3} keyboard="number-pad" />
      <Choices title="Giới tính" options={genders} value={values.gender} disabled={disabled} problem={problems.gender}
        onChange={gender => change({ gender })} />
      <Field form={form} name="occupation" label="Nghề nghiệp" max={80} />
      <Field form={form} name="phone" label="Số điện thoại" max={20} keyboard="phone-pad" />
      <Field form={form} name="email" label="Email" max={120} keyboard="email-address" />
    </Section>
  );
}

export function HealthStep({ form }: Step) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { values, problems, disabled, change } = form;
  return (
    <>
      <Section title="Đau và khó chịu">
        <Flag form={form} name="hasPainNow" title="Hiện tại có đau hoặc khó chịu không?" />
        {values.hasPainNow && (
          <>
            <Field form={form} name="painLocation" label="Vị trí đau hoặc khó chịu" placeholder="Ví dụ: gối trái, lưng dưới" max={300} />
            <View style={[{ gap: 12 }, width / fontScale >= 370 && { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
              <View style={{ flexShrink: 1 }}>
                <Text style={[type.label, { color: c.text }]}>Mức độ đau</Text>
                <Text style={type.small}>0 là không đau, 10 là đau nhất</Text>
              </View>
              <Stepper label="mức độ đau" value={values.painLevel} min={0} max={10} large disabled={disabled}
                onChange={painLevel => change({ painLevel })} />
            </View>
          </>
        )}
        <View style={{ gap: 4 }}>
          <Marks title="Dấu hiệu cảnh báo" options={warningSigns} value={values.warningSigns} disabled={disabled}
            onChange={signs => change({ warningSigns: signs })} />
          <Problem>{problems.warningSigns}</Problem>
        </View>
      </Section>
      <Section title="Bệnh sử" hint="Để trống những mục khách không có.">
        <Field form={form} name="injuries" label="Chấn thương" placeholder="Ví dụ: trật vai cũ, đau cổ tay" max={500} lines />
        <Field form={form} name="currentConditions" label="Bệnh lý hiện tại" placeholder="Ví dụ: tăng huyết áp, thoát vị đĩa đệm" max={500} lines />
        <Field form={form} name="surgeries" label="Phẫu thuật từng có" placeholder="Ví dụ: mổ dây chằng chéo, mổ vai" max={500} lines />
        <Field form={form} name="medications" label="Thuốc đang dùng" placeholder="Ví dụ: thuốc huyết áp, thuốc giảm đau" max={500} lines />
        <Field form={form} name="doctorRestrictions" label="Hạn chế vận động do bác sĩ" placeholder="Ví dụ: không squat sâu, hạn chế tải nặng" max={500} lines />
        <Text style={type.small}>Nếu có hạn chế do bác sĩ, hệ thống có thể tạm hoãn đánh giá khách.</Text>
      </Section>
    </>
  );
}

export function LifestyleStep({ form }: Step) {
  const { values, disabled, change } = form;
  return (
    <Section title="Lối sống và dinh dưỡng" hint="Mục nào khách chưa rõ thì để trống.">
      <Numbers form={form} names={["mealsPerDay", "sleepHours"]} />
      <Choices title="Mức độ căng thẳng" options={stressLevels} value={values.stressLevel} disabled={disabled}
        onChange={stressLevel => change({ stressLevel })} />
      <Choices title="Mức độ vận động trong công việc" options={workLevels} value={values.workActivityLevel} disabled={disabled}
        onChange={workActivityLevel => change({ workActivityLevel })} />
      <Flag form={form} name="usuallyEatOut" title="Có thường ăn ngoài không?" />
      <Flag form={form} name="drinkEnoughWater" title="Có uống đủ nước không?" />
      <Field form={form} name="foodAllergies" label="Dị ứng thực phẩm" placeholder="Ví dụ: hải sản, đậu phộng, sữa" max={500} lines />
    </Section>
  );
}

const ratio = (value: number, digits: number) => value.toFixed(digits).replace(".", ",");
function BodyStep({ form }: Step) {
  const c = useTheme();
  const [height, weight, waist, hip] = (["heightCm", "weightKg", "waistCm", "hipCm"] as const).map(key => numberValue(form.values[key]) || 0);
  const shown = [
    ["BMI", height && weight ? ratio(weight! / (height / 100) ** 2, 1) : ""],
    ["Tỷ lệ eo trên hông", waist && hip ? ratio(waist / hip, 2) : ""],
  ];
  return (
    <Section title="Chỉ số cơ thể" hint="Chiều cao và cân nặng là bắt buộc.">
      <Numbers form={form} names={["heightCm", "weightKg", "bodyFatPercent", "waistCm", "hipCm", "restingHeartRate"]} />
      {shown.map(([label, value]) => !!value && (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
          <Text style={[type.body, { color: c.secondary, flexShrink: 1 }]}>{label}</Text>
          <Text style={[type.label, { color: c.text }]}>{value}</Text>
        </View>
      ))}
    </Section>
  );
}

function GoalSection({ form }: Step) {
  const { values, problems, disabled, change } = form;
  return (
    <Section title="Mục tiêu">
      <Choices title="Mục tiêu chính" options={goals} value={values.primaryGoal} disabled={disabled} problem={problems.primaryGoal}
        onChange={primaryGoal => change({ primaryGoal })} />
      <Numbers form={form} names={["targetWeightKg"]} />
      <Field form={form} name="targetTimeframe" label="Thời gian mong muốn" placeholder="Ví dụ: 3 tháng, 6 tháng" max={60} />
    </Section>
  );
}

/** Mục tiêu cho giai đoạn mới. Không hỏi lại lịch sử tập cũ, giống web. */
export function GoalStep({ form }: Step) {
  return (
    <>
      <GoalSection form={form} />
      <Section title="Tập luyện">
        <Flag form={form} name="currentlyTraining" title="Khách có tập đều mỗi tuần không?" />
        {form.values.currentlyTraining && <Numbers form={form} names={["trainingDaysPerWeek", "sessionDurationMinutes"]} />}
      </Section>
    </>
  );
}

function TrainingStep({ form }: Step) {
  const { values, problems, disabled, change } = form;
  const { currentlyTraining: training, trainingExperience: experience } = values;
  const past = !!experience && experience !== "none";
  return (
    <>
      <Section title="Tập luyện">
        <Flag form={form} name="currentlyTraining" title="Hiện tại có đang tập không?" />
        {training && <Numbers form={form} names={["trainingDaysPerWeek", "sessionDurationMinutes"]} />}
        <Choices title={training ? "Kinh nghiệm tập luyện" : "Trước đây đã từng tập chưa?"} options={experiences} value={experience}
          disabled={disabled} problem={problems.trainingExperience} onChange={trainingExperience => change({ trainingExperience })} />
        {past && !training && <Field form={form} name="breakDuration" label="Đã nghỉ tập bao lâu" placeholder="Ví dụ: 6 tháng" max={60} />}
        {past && <Field form={form} name="sportsHistory" label="Các môn đã từng tập" placeholder="Ví dụ: Gym, chạy bộ, boxing" max={400} />}
      </Section>
      <GoalSection form={form} />
    </>
  );
}

/** Web bật sẵn ba mục này. Trên app để tắt, HLV hỏi khách rồi mới bật. */
function ConsentStep({ form }: Step) {
  return (
    <Section title="Khách đồng ý" hint="Hỏi khách từng mục rồi mới bật.">
      <Flag form={form} name="allowDataStorage" title="Đồng ý lưu dữ liệu" hint="Bắt buộc. Dữ liệu được lưu an toàn trong hệ thống." />
      <Flag form={form} name="allowAiAnalysis" title="Đồng ý để hệ thống phân tích dữ liệu"
        hint="Bắt buộc. Dùng khảo sát và đánh giá để gợi ý lộ trình phù hợp." />
      <Flag form={form} name="allowMediaStorage" title="Đồng ý lưu ảnh và video" hint="Không bắt buộc. Dùng để theo dõi tư thế." />
      <Text style={type.small}>Chụp ảnh ở mục Ảnh tư thế trong hồ sơ khách.</Text>
    </Section>
  );
}

export const surveyViews = [InfoStep, HealthStep, LifestyleStep, BodyStep, TrainingStep, ConsentStep];
