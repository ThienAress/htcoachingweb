import { shiftDateKey, vietnamDateKey } from "../ui/dates";

export const weekdays = ["Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy", "Chủ nhật"];

const clock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function checkinTime(time: string) {
  const date = new Date(time);
  return { day: vietnamDateKey(date).split("-").reverse().join("/"), hour: clock.format(date) };
}

/** "15/02/2026" thành "hôm nay", "hôm qua", "ngày mai" hoặc giữ nguyên ngày. */
export function dayName(day: string, today = vietnamDateKey()) {
  const key = day.split("/").reverse().join("-");
  return key === today ? "hôm nay" : key === shiftDateKey(today, -1) ? "hôm qua"
    : key === shiftDateKey(today, 1) ? "ngày mai" : day;
}

const weekday = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", weekday: "long" });

/** "21/12/2026" thành "Hôm nay", "Hôm qua" hoặc "Thứ Hai, 21/12"; ngày khác năm giữ cả năm. */
export function dayHeading(day: string, today: string) {
  const near = dayName(day, today);
  if (near !== day) return near[0]!.toUpperCase() + near.slice(1);
  const key = day.split("/").reverse().join("-");
  return weekday.format(new Date(key + "T00:00:00Z")) + ", " + (key.slice(0, 4) === today.slice(0, 4) ? day.slice(0, 5) : day);
}

/** Thứ hai "2026-12-21" thành "21/12 đến 27/12". */
export function weekRange(monday: string) {
  return [monday, shiftDateKey(monday, 6)].map(key => key.slice(5).split("-").reverse().join("/")).join(" đến ");
}

export function maskTime(value: string, separator: "/" | ":") {
  const digits = value.replace(/\D/g, "").slice(0, separator === "/" ? 8 : 4);
  const chunks = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  return chunks.filter(Boolean).join(separator);
}

export function parseTime(day: string, hour: string, original: string) {
  const initial = checkinTime(original);
  if (day === initial.day && hour === initial.hour) return original;
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hour)) return;
  const key = day.split("/").reverse().join("-");
  if (key.slice(0, 4) < vietnamDateKey().slice(0, 4)) return;
  const date = new Date(key + "T" + hour + ":00+07:00");
  if (Number.isFinite(date.getTime()) && vietnamDateKey(date) === key) return date.toISOString();
}
