import type { JournalDay } from "@htcoaching/contracts";
import { numberText, numberValue } from "./numbers";

// Nước lưu bằng ml, còn trên màn hình đọc và nhập bằng lít.
export const goals = [
  { key: "sleepHours", label: "Giấc ngủ (giờ)", title: "Giấc ngủ", unit: "giờ", min: 0, max: 24, step: 0.5, first: 7, scale: 1 },
  { key: "waterMl", label: "Nước uống (lít)", title: "Nước uống", unit: "lít", min: 0, max: 20, step: 0.25, first: 0.25, scale: 1000 },
  { key: "steps", label: "Số bước", title: "Số bước", unit: "bước", min: 0, max: 200000, step: 500, first: 1000, scale: 1, integer: true },
] as const;

export const ratings = [
  { key: "energy", label: "Năng lượng", choices: ["Cạn kiệt", "Bình thường", "Rất sung sức"] },
  { key: "hunger", label: "Cảm giác đói", choices: ["Ít đói", "Đói vừa", "Rất đói"] },
  { key: "stress", label: "Căng thẳng", choices: ["Thư giãn", "Căng thẳng vừa", "Rất căng thẳng"] },
  { key: "soreness", label: "Đau mỏi", choices: ["Không đáng kể", "Đau mỏi vừa", "Rất đau mỏi"] },
  { key: "pain", label: "Mức đau", choices: ["Không đau", "Đau vừa", "Đau nhiều"] },
] as const;
export type Rating = typeof ratings[number]["key"];

export function optionIndex(value: number | null): number {
  if (value === null) return -1;
  return value <= 4 ? 0 : value <= 7 ? 1 : 2;
}

export function optionValue(key: Rating, index: number) {
  return index === 0 && key === "pain" ? 0 : (index + 1) * 3;
}

export function wellnessValues(day: JournalDay) {
  const { sleepHours, steps, waterMl, ...other } = day.wellness;
  return {
    ...other, sleepHours: numberText(sleepHours), waterMl: numberText(waterMl === null ? null : waterMl / 1000),
    steps: numberText(steps), sharedNote: day.sharedNote ?? "",
  };
}
export type Values = ReturnType<typeof wellnessValues>;

export function wellnessPatch(values: Values, self: boolean) {
  const { sleepHours, waterMl, steps, sharedNote, painArea, ...other } = values;
  const litres = numberValue(waterMl);
  return {
    wellness: {
      ...other, sleepHours: numberValue(sleepHours), waterMl: litres === null ? null : Math.round(litres * 1000),
      steps: numberValue(steps, true), painArea: painArea.trim(),
    },
    ...(!self && { notes: { shared: sharedNote.trim() } }),
  };
}
