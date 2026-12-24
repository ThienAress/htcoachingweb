import type { F1Summary, F1SummaryStage } from "@htcoaching/contracts";
import { amount } from "../ui/Nutrition";
import { metricLabels, postures, ratings, squatViews } from "./assessmentLabels";
import { experiences, genderLabels, goals, stressLevels, warningSigns, workLevels } from "./labels";

type Profile = NonNullable<F1SummaryStage["profile"]>;
type Assessment = NonNullable<F1Summary["assessment"]>;
type Rows = [label: string, value: string][];

const named = <T extends string>(options: readonly (readonly [T, string])[], value: T | null) => options.find(([key]) => key === value)?.[1] ?? "";
const yes = (value: boolean) => value ? "Có" : "Không";
const written = (value: string) => value.trim() || "Không có";
const unit = (value: number | null, suffix: string) => value === null ? "" : amount(value) + suffix;
const joined = (items: string[]) => items.filter(Boolean).join(", ");
/** Mục chưa ghi thì bỏ hẳn, để báo cáo chỉ còn điều đã biết. */
const known = (rows: Rows) => rows.filter(([, value]) => value);

export const bodyRows = ({ weightKg, bmi, bodyFatPercent, waistCm, hipCm, restingHeartRate }: F1SummaryStage["body"]) => known([
  [bmi === null ? "Cân nặng" : "Cân nặng, BMI", weightKg === null ? "" : joined([unit(weightKg, " kg"), unit(bmi, "")])],
  ["Tỷ lệ mỡ", unit(bodyFatPercent, "%")],
  [waistCm === null ? "Vòng hông" : hipCm === null ? "Vòng eo" : "Vòng eo, vòng hông", joined([unit(waistCm, " cm"), unit(hipCm, " cm")])],
  ["Nhịp tim nghỉ", unit(restingHeartRate, " nhịp/phút")],
]);
export const customerRows = ({ age, gender, occupation }: F1Summary["customer"], body: F1SummaryStage["body"]) => [...known([
  ["Tuổi", amount(age)], ["Giới tính", genderLabels[gender]], ["Nghề nghiệp", occupation], ["Chiều cao", unit(body.heightCm, " cm")],
]), ...bodyRows(body)];

export const healthRows = ({ healthScreening: health, lifestyleNutrition: life }: Profile) => known([
  ["Đau hoặc khó chịu", health.hasPainNow ? joined([...health.painLocation, "mức " + amount(health.painLevel) + "/10"]) : "Không"],
  ["Chấn thương", written(health.injuries)], ["Bệnh lý hiện tại", written(health.currentConditions)], ["Phẫu thuật", written(health.surgeries)],
  ["Thuốc đang dùng", written(health.medications)], ["Hạn chế do bác sĩ", written(health.doctorRestrictions)],
  ["Dấu hiệu cảnh báo", written(joined(health.warningSigns.map(sign => named(warningSigns, sign))))],
  ["Giấc ngủ", unit(life.sleepHours, " giờ mỗi đêm")], ["Mức căng thẳng", named(stressLevels, life.stressLevel)],
  ["Vận động khi làm việc", named(workLevels, life.workActivityLevel)], ["Bữa ăn mỗi ngày", unit(life.mealsPerDay, "")],
  ["Ăn ngoài thường xuyên", yes(life.usuallyEatOut)], ["Uống đủ nước", yes(life.drinkEnoughWater)], ["Dị ứng thực phẩm", written(life.foodAllergies)],
]);

export const goalRows = ({ trainingProfileGoal: goal }: Profile) => known([
  ["Mục tiêu chính", named(goals, goal.primaryGoal)], ["Cân nặng mong muốn", unit(goal.targetWeightKg, " kg")],
  ["Thời gian mong muốn", goal.targetTimeframe], ["Đang tập luyện", yes(goal.currentlyTraining)],
  ["Kinh nghiệm", named(experiences, goal.trainingExperience)], ["Đã nghỉ tập", goal.breakDuration],
  ["Số ngày tập mỗi tuần", unit(goal.trainingDaysPerWeek, "")], ["Thời lượng mỗi buổi", unit(goal.sessionDurationMinutes, " phút")],
  ["Các môn từng tập", joined(goal.sportsHistory)],
]);

export function assessmentRows({ level, posture, overheadSquat }: Assessment): Rows {
  const still = Object.entries(postures).map(([part, [, options]]) => {
    const sign = posture[part as keyof typeof posture];
    return sign === "normal" ? "" : named<string>(options, sign);
  });
  const squat = Object.entries(squatViews).flatMap(([view, { options }]) => overheadSquat[view as keyof typeof overheadSquat].signs.map(sign => named<string>(options, sign)));
  const clear = Object.values(overheadSquat).every(({ normal }) => normal);
  return [
    ["Mức thể chất", ratings[level].label], ["Tư thế tĩnh", joined(still) || "Bình thường"],
    ["Overhead Squat", joined(squat) || (clear ? "Không có biểu hiện sai" : "Chưa đánh giá đủ góc")],
  ];
}
/** Điểm và mức của từng hạng mục, kèm tên các bài đã test. */
export const testRows = ({ metrics }: Assessment) => (Object.keys(metricLabels) as (keyof typeof metricLabels)[]).map(key => {
  const { score, level, tests } = metrics[key];
  const rating = level ? ratings[level].label : "";
  return {
    label: metricLabels[key], unit: "", from: "", to: score === null ? rating || "Chưa đánh giá" : amount(score) + "/10",
    note: joined([score === null ? "" : rating, ...tests.map(({ name }) => name)]),
  };
});
