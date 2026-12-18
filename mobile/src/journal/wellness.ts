import type { JournalDay } from "@htcoaching/contracts";
import { numberValue } from "./numbers";

export const goals = [
  { key: "sleepHours", label: "Giấc ngủ (giờ)", title: "Giấc ngủ", unit: "giờ", min: 0, max: 24 },
  { key: "waterMl", label: "Nước uống (ml)", title: "Nước uống", unit: "lít", min: 0, max: 20000, integer: true },
  { key: "steps", label: "Số bước", title: "Số bước", unit: "bước", min: 0, max: 200000, integer: true },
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
    ...other, sleepHours: String(sleepHours ?? ""), waterMl: String(waterMl ?? ""),
    steps: String(steps ?? ""), sharedNote: day.sharedNote ?? "",
  };
}
export type Values = ReturnType<typeof wellnessValues>;

export function wellnessPatch(values: Values, self: boolean) {
  const { sleepHours, waterMl, steps, sharedNote, painArea, ...other } = values;
  return {
    wellness: {
      ...other, sleepHours: numberValue(sleepHours), waterMl: numberValue(waterMl),
      steps: numberValue(steps), painArea: painArea.trim(),
    },
    ...(!self && { notes: { shared: sharedNote.trim() } }),
  };
}
