import { View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { Input, Segments, Stepper, Toggle } from "../ui/Inputs";
import { ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";
import { Choices, Marks, NumberFields, Section } from "./Fields";
import type { Form } from "./form";
import {
  equipments, experiences, genders, goals, painAreas, plankVariants, pushVariants, stressLevels, trainingNow, warningSigns,
  workActivities,
} from "./labels";

const histories = [
  ["injuries", "Chấn thương từng gặp"], ["currentConditions", "Bệnh lý hiện tại"], ["surgeries", "Phẫu thuật từng có"],
  ["medications", "Thuốc đang dùng"],
] as const;

export function Screening({ form }: { form: Form }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { values, problems, disabled, change } = form;
  return (
    <>
      <View style={{ gap: 8 }}>
        <View style={{ borderRadius: 18, backgroundColor: c.muted }}>
          <ListRow title="Cho phép lưu thông tin sức khỏe"
            hint="Dùng để đánh giá và gợi ý tập luyện. Chỉ bạn xem được, HLV và quản trị viên không đọc được."
            trailing={<Toggle accessibilityLabel="Cho phép lưu thông tin sức khỏe" value={values.consent} disabled={disabled}
              onValueChange={consent => change({ consent })} />} />
        </View>
        {!!problems.consent && <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>{problems.consent}</Text>}
      </View>
      <Section title="Dấu hiệu cần lưu ý" hint="Nếu có, bạn nên gặp bác sĩ trước khi tự kiểm tra thể lực.">
        <Marks title="Bạn có đang gặp dấu hiệu nào không?" options={warningSigns} value={values.warningSigns} disabled={disabled}
          onChange={signs => change({ warningSigns: signs })} />
        <Input label="Bác sĩ có dặn hạn chế vận động không?" placeholder="Để trống nếu không có" value={values.doctorRestrictions}
          maxLength={500} editable={!disabled} onChangeText={doctorRestrictions => change({ doctorRestrictions })} />
      </Section>
      <Section title="Đau và chấn thương" hint="Để chọn bài phù hợp và tránh vùng đang đau.">
        <View style={[{ gap: 12 }, width / fontScale >= 370 && { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={[type.label, { color: c.text }]}>Mức độ đau hiện tại</Text>
            <Text style={type.small}>0 là không đau, 10 là đau nhất</Text>
          </View>
          <Stepper label="mức độ đau" value={values.painLevel} min={0} max={10} large disabled={disabled}
            onChange={painLevel => change({ painLevel })} />
        </View>
        {values.painLevel > 0 && (
          <Marks title="Vùng đang đau" options={painAreas} value={values.painLocation} disabled={disabled}
            onChange={painLocation => change({ painLocation })} />
        )}
        {histories.map(([key, label]) => (
          <Input key={key} label={label} placeholder="Để trống nếu không có" value={values[key]} maxLength={500} editable={!disabled}
            onChangeText={value => change({ [key]: value })} />
        ))}
      </Section>
    </>
  );
}

export function Profile({ form }: { form: Form }) {
  const c = useTheme();
  const { values, problems, disabled, change } = form;
  return (
    <>
      <Section title="Số đo cơ bản" hint="Để tra bảng chuẩn, tính chỉ số cơ thể và vùng nhịp tim.">
        <View style={{ gap: 8 }}>
          <Text style={[type.label, { color: c.text }]}>Giới tính sinh học</Text>
          <Segments label="Giới tính sinh học" options={genders} value={values.gender as "male"} disabled={disabled}
            onChange={gender => change({ gender })} />
          {!!problems.gender && <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>{problems.gender}</Text>}
        </View>
        <NumberFields form={form} width={100} names={["age", "heightCm", "weightKg"]} />
        <Text style={type.body}>Bốn ô dưới không bắt buộc. Nhịp tim nghỉ đo lúc vừa thức dậy, giúp tính vùng nhịp tim sát hơn.</Text>
        <NumberFields form={form} names={["waistCm", "hipCm", "restingHeartRate", "sleepHours"]} />
        <Choices title="Mức căng thẳng" options={stressLevels} value={values.stressLevel} disabled={disabled}
          onChange={stressLevel => change({ stressLevel })} />
        <Choices title="Tính chất công việc" options={workActivities} value={values.workActivityLevel} disabled={disabled}
          onChange={workActivityLevel => change({ workActivityLevel })} />
      </Section>
      <Section title="Hồ sơ tập luyện" hint="Để chọn giai đoạn bắt đầu và số buổi phù hợp.">
        <Choices title="Hiện tại" options={trainingNow} value={values.currentlyTraining} disabled={disabled} problem={problems.currentlyTraining}
          onChange={currentlyTraining => change({ currentlyTraining })} />
        <Choices title="Kinh nghiệm tập" options={experiences} value={values.trainingExperience} disabled={disabled}
          problem={problems.trainingExperience} onChange={trainingExperience => change({ trainingExperience })} />
        <NumberFields form={form} names={["trainingDaysPerWeek", "sessionDurationMinutes"]} />
        <Input label="Đã nghỉ tập bao lâu?" placeholder="Để trống nếu không nghỉ" value={values.breakDuration} maxLength={60} editable={!disabled}
          onChangeText={breakDuration => change({ breakDuration })} />
        <Choices title="Mục tiêu chính" options={goals} value={values.primaryGoal} disabled={disabled} problem={problems.primaryGoal}
          onChange={primaryGoal => change({ primaryGoal })} />
        <Choices title="Dụng cụ có sẵn" options={equipments} value={values.equipment} disabled={disabled}
          onChange={equipment => change({ equipment })} />
      </Section>
    </>
  );
}

export function Tests({ form, light }: { form: Form; light: boolean }) {
  const { values, problems, disabled, change } = form;
  return (
    <>
      <TimeWarning>
        {"Khởi động 5 đến 10 phút trước khi làm. Dừng ngay nếu đau tức ngực, chóng mặt hoặc khó thở bất thường." +
          (light ? " Phần sàng lọc có điểm cần thận trọng nên bạn chỉ làm các cách nhẹ hơn." : "")}
      </TimeWarning>
      <Text style={type.body}>Làm ít nhất một bài. Bài nào chưa làm được thì bỏ trống. Bạn có thể khóa máy khi tập, số đã nhập vẫn còn.</Text>
      <Section title="Push-Up" hint="Làm liên tục nhiều lần nhất có thể với tư thế đúng, không nghỉ giữa chừng. Bảng chuẩn của nam là hít đất chuẩn, của nữ là hít đất quỳ gối.">
        <Choices title="Cách bạn đã làm" options={light ? pushVariants.filter(([key]) => key !== "standard") : pushVariants}
          value={values.pushVariant} disabled={disabled} problem={problems.pushVariant} onChange={pushVariant => change({ pushVariant })} />
        <NumberFields form={form} names={["pushReps"]} />
      </Section>
      <Section title="30-Second Chair Stand" hint="Ngồi ghế cao khoảng 43 cm, khoanh tay trước ngực, đứng lên ngồi xuống nhiều nhất có thể trong 30 giây. Bảng chuẩn chỉ dành cho người từ 60 tuổi, dưới 60 tuổi thì lưu làm mốc so sánh.">
        <NumberFields form={form} names={["chairReps"]} />
      </Section>
      <Section title="Plank" hint="Chống khuỷu tay, giữ thân thẳng từ vai tới gót. Dừng khi hông võng hoặc không giữ được tư thế.">
        <Choices title="Cách bạn đã làm" options={light ? plankVariants.filter(([key]) => key !== "full") : plankVariants}
          value={values.plankVariant} disabled={disabled} problem={problems.plankVariant} onChange={plankVariant => change({ plankVariant })} />
        <NumberFields form={form} names={["plankSeconds"]} />
      </Section>
      <Section title="Rockport 1-Mile Walk" hint="Đi bộ nhanh 1,6 km trên mặt phẳng, bấm giờ và đo nhịp tim ngay khi về đích.">
        <NumberFields form={form} names={["walkMinutes", "walkEndHeartRate"]} />
      </Section>
    </>
  );
}
