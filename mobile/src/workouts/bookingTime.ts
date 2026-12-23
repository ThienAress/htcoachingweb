import { displayDay } from "./labels";

export type Interval = { startTime: string; endTime: string };
export const weekdays = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
export const weekday = (day: string) => weekdays[new Date(day + "T00:00:00Z").getUTCDay()]!;
export const shortDay = (day: string) => displayDay(day).slice(0, 5);
export const dayLabel = (day: string) => weekday(day) + " " + shortDay(day);
export const weekLabel = (day: string) => {
  const d = new Date(day + "T00:00:00Z").getUTCDay();
  return d === 0 ? "CN" : "T" + (d + 1);
};

export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function duration({ startTime, endTime }: Interval) {
  return (endTime === "00:00" ? 1440 : minutes(endTime)) - minutes(startTime);
}
