import type { CoachContract, ContractStatus } from "@htcoaching/contracts";
import { packageLabel } from "../coach/packageLabels";
import { hour, vietnamDateKey } from "../ui/dates";
import { displayDay } from "../workouts/labels";

/** Phần hai phía cùng đọc: HLV xem trước đúng nội dung khách nhận. */
export type ContractContent = Pick<CoachContract,
  "id" | "coach" | "client" | "terms" | "sections" | "coachSignature" | "clientSignature">;
export type Rows = [label: string, value: string][];

const grouped = new Intl.NumberFormat("vi-VN");
export const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
/** "6000000" thành "6.000.000" ngay lúc gõ. */
export const groupDigits = (value: string) => digits(value) && grouped.format(Number(digits(value)));
export const money = (value: number) => grouped.format(value) + "\u00a0đ";

export const dayOf = (time: string) => displayDay(vietnamDateKey(new Date(time)));
/** Hạn ký chỉ cách vài ngày nên bỏ năm cho gọn. */
export const shortDay = (time: string) => dayOf(time).slice(0, 5);
export const clock = (time: string) => hour.format(new Date(time)) + " ngày " + dayOf(time);
export const contractCode = (id: string) => id.slice(-6).toUpperCase();
export const period = (start: string | null, end: string | null) => start && end ? displayDay(start) + " đến " + displayDay(end) : "";

export const waiting = (status: ContractStatus) => status === "sent" || status === "viewed";
export const firstName = (name: string) => name.trim() || "khách";

export function termRows({ packageName, sessions, pricePerSession, totalAmount, startDate, endDate }: CoachContract["terms"]): Rows {
  return [
    ["Gói tập", packageLabel(packageName)], ["Số buổi", sessions ? sessions + " buổi" : ""],
    ["Giá mỗi buổi", pricePerSession ? money(pricePerSession) : ""], ["Tổng tiền", totalAmount ? money(totalAmount) : ""],
    ["Thời gian", period(startDate, endDate)],
  ];
}

export function coachRows({ name, birthYear, address, phone, email }: CoachContract["coach"]): Rows {
  return [["Họ và tên", name], ["Năm sinh", birthYear], ["Địa chỉ", address], ["Số điện thoại", phone], ["Email", email]];
}

export function clientRows({ name, phone, email }: CoachContract["client"]): Rows {
  return [["Họ và tên", name], ["Số điện thoại", phone], ["Email", email]];
}

/** Cộng tháng rồi lùi một ngày: 01/01 cộng 3 tháng là 31/03. Tháng thiếu ngày thì lấy ngày cuối tháng. */
export function endAfter(start: string, months: number) {
  const [year, month, day] = start.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  const end = day > last ? new Date(Date.UTC(year, month - 1 + months, last)) : new Date(Date.UTC(year, month - 1 + months, day - 1));
  return end.toISOString().slice(0, 10);
}
