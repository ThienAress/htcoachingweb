import type { WeeklyCheckin, WeeklyMeasurements, WeeklyPeriod } from "@htcoaching/contracts";
import { numberText, numberValue } from "./numbers";

export const measures = [
  { key: "weightKg", label: "Cân nặng", unit: "kg", min: 30, max: 350 },
  { key: "waistCm", label: "Vòng eo", unit: "cm", min: 30, max: 300 },
  { key: "hipCm", label: "Vòng hông", unit: "cm", min: 30, max: 300 },
  { key: "abdomenCm", label: "Vòng bụng", unit: "cm", min: 30, max: 300 },
  { key: "bodyFatPercent", label: "Tỷ lệ mỡ cơ thể", unit: "%", min: 1, max: 80 },
  { key: "skeletalMusclePercent", label: "Tỷ lệ cơ xương", unit: "%", min: 1, max: 80 },
] as const;

export type WeekValues = Record<keyof WeeklyMeasurements, string>;

export function formValues(body: WeeklyMeasurements) {
  return Object.fromEntries(measures.map(({ key }) => [key, numberText(body[key])])) as WeekValues;
}

export function measurements(values: WeekValues): WeeklyMeasurements {
  return {
    weightKg: numberValue(values.weightKg), waistCm: numberValue(values.waistCm),
    hipCm: numberValue(values.hipCm), abdomenCm: numberValue(values.abdomenCm),
    bodyFatPercent: numberValue(values.bodyFatPercent), skeletalMusclePercent: numberValue(values.skeletalMusclePercent),
  };
}

const formatRatio = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
export function waistHipRatio({ waistCm, hipCm }: WeeklyMeasurements) {
  if (!waistCm || !hipCm || waistCm < 30 || waistCm > 300 || hipCm < 30 || hipCm > 300) return "—";
  return formatRatio.format(waistCm / hipCm);
}

export function periodAt(periods: WeeklyPeriod[], date: string) {
  return periods.find(period => period.rangeStartDateKey <= date && date <= period.endDateKey);
}

const weekday = (key: string) => key.slice(8).replace(/^0/, "");
const monthName = (key: string) => "tháng " + key.slice(5, 7).replace(/^0/, "");
export function periodText({ rangeStartDateKey: from, endDateKey: to }: WeeklyPeriod) {
  return weekday(from) + (monthOf(from) === monthOf(to) ? "" : " " + monthName(from)) + " đến " + weekday(to) + " " + monthName(to);
}

/** Kỳ đang mở: theo lựa chọn, theo ngày trong thông báo, rồi tới kỳ chứa ngày đang xem hoặc hôm nay. */
export function openedPeriod(periods: WeeklyPeriod[], { dateKey, today, direct, chosen }: {
  dateKey: string; today: string; direct: boolean; chosen?: string;
}) {
  const initial = periodAt(periods, dateKey) ?? periodAt(periods, today);
  const selected = periods.find(period => period.startDateKey === chosen);
  const key = selected?.startDateKey ?? (direct ? dateKey : initial?.startDateKey ?? dateKey);
  return { key, period: periods.find(period => period.startDateKey === key) };
}

export const dayMonth = (date: string) => date.slice(8) + "/" + date.slice(5, 7);
export const monthOf = (date: string) => date.slice(0, 7);

export function lockMessage(week: WeeklyCheckin, future: boolean) {
  if (week.writeMode === "closed") return future
    ? "Kỳ này chưa thể nhập vì thời gian báo cáo chưa bắt đầu."
    : "Kỳ này đang khóa. Bạn có thể xem lại số đo.";
  if (week.accessMode === "self_managed" || week.status === "draft") return "";
  if (week.writeMode === "historical") return "Báo cáo của kỳ đã qua đã được gửi và khóa.";
  return week.correctionCount
    ? "Bạn đã sử dụng lượt cập nhật duy nhất cho tuần này."
    : "Bạn còn một lượt cập nhật cho tuần này.";
}
