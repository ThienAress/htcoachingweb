import type { TrainingBooking } from "@htcoaching/contracts";
import { displayDay } from "./labels";

export type Interval = { startTime: string; endTime: string };
export type Slot = Interval & { occurrenceDateKey: string; notes: string };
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

export function clockTime(value: number) {
  const hour = Math.floor(value / 60) % 24;
  return String(hour).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}

export function otherTimes(times: Interval[], day: string, booking?: Pick<TrainingBooking, "occurrenceDateKey" | "startTime" | "endTime">) {
  if (!booking || day !== booking.occurrenceDateKey) return times;
  // API chỉ trả giờ. Chỉ bỏ đúng một khoảng khớp với buổi đang đổi.
  const own = times.findIndex(item => item.startTime === booking.startTime && item.endTime === booking.endTime);
  return times.filter((_, index) => index !== own);
}

export function conflict(times: Interval[], start: number, length: number) {
  return times.find(time => start < (time.endTime === "00:00" ? 1440 : minutes(time.endTime))
    && start + length > minutes(time.startTime));
}

export function startError(day: string, time: string, now: number) {
  const start = Date.parse(day + "T" + time + ":00+07:00");
  if (start <= now) return "Giờ này đã qua. Hãy chọn giờ khác.";
  if (start > now + 56 * 86_400_000) return "Hãy chọn giờ trong 56 ngày tới.";
}

export function timeError(slot: Slot, times: Interval[], now = Date.now(), coach = false) {
  const quarter = /^([01]\d|2[0-3]):(00|15|30|45)$/;
  if (!quarter.test(slot.startTime) || !quarter.test(slot.endTime)) return "Chọn giờ theo bước 15 phút, ví dụ 18:15.";
  const length = duration(slot);
  if (length < 0) return "Buổi tập cần kết thúc trước hoặc đúng 24:00.";
  if (length < 15 || length > 240) return "Buổi tập cần kéo dài từ 15 phút đến 4 giờ.";
  const error = startError(slot.occurrenceDateKey, slot.startTime, now);
  if (error) return error;
  const overlap = conflict(times, minutes(slot.startTime), length);
  if (overlap) return (coach ? "Bạn đã có lịch từ " : "HLV bận từ ") + overlap.startTime + " đến " + overlap.endTime +
    (coach ? ". Hãy chọn giờ khác." : ". Bạn chọn giờ khác nhé.");
}
