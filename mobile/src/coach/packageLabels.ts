import type { CoachPackageItem } from "@htcoaching/contracts";
import { packageEnd } from "../account/packageCards";

const trial = "Trail(Trải nghiệm)";
export const kinds = [["1-1", "Tập 1-1"], ["Online", "Online"], ["trial", "Trải nghiệm"]] as const;
export const levels = [["Cơ Bản", "Cơ bản"], ["Nâng Cao", "Nâng cao"], ["Vip", "VIP"]] as const;
export type Kind = (typeof kinds)[number][0];
export type Level = (typeof levels)[number][0];

/** Tên gói lưu trên máy chủ ghép từ mức hỗ trợ và cách tập, như trang đơn hàng trên web. */
export const packageValue = (kind: Kind, level: Level | null) => kind === "trial" ? trial : level ? level + "(" + kind + ")" : "";

export function packageParts(value: string): { kind: Kind; level: Level | null } | undefined {
  if (value === trial) return { kind: "trial", level: null };
  const name = value.replace(" (", "(");
  for (const [level] of levels) for (const [kind] of kinds) if (packageValue(kind, level) === name) return { kind, level };
}

/** Gói đặt tên khác danh sách trên web thì giữ nguyên tên đã lưu. */
export function packageLabel(value: string) {
  const parts = packageParts(value);
  if (!parts) return value || "Gói tập";
  return parts.level ? levels.find(([level]) => level === parts.level)![1] + " " + parts.kind : "Trải nghiệm";
}

/** Vế trái là giá trị web đang lưu, vế phải là tên hiển thị. */
export const places: readonly (readonly [string, string])[] = [
  ["Waystation Trương Văn Hải", "Waystation Trương Văn Hải"], ["Waystation Dân chủ", "Waystation Dân Chủ"],
  ["Waystation Hiệp Bình", "Waystation Hiệp Bình"], ["Waystation Nguyễn Xí", "Waystation Nguyễn Xí"],
  ["Waystation Ung Văn Khiêm", "Waystation Ung Văn Khiêm"], ["Waystation Trần Thị Điệu", "Waystation Trần Thị Điệu"],
  ["Chung cư Flora Novia", "Chung cư Flora Novia"], ["Chung cư Phú Đông Sky Garden", "Chung cư Phú Đông Sky Garden"],
  ["Home gym", "Tập tại nhà"],
];
export const placeLabel = (value: string) => places.find(([saved]) => saved === value)?.[1] ?? value;

export function sessionsLeft({ sessions, totalSessions }: Pick<CoachPackageItem, "sessions" | "totalSessions">) {
  if (sessions === null) return "";
  return "còn " + sessions + (totalSessions ? " trên " + totalSessions : "") + " buổi";
}

/** Dòng phụ trong danh sách gói tập. */
export function packageHint(item: CoachPackageItem) {
  const rest = item.state === "pending" ? item.sessions === null ? "" : item.sessions + " buổi"
    : item.state === "active" ? sessionsLeft(item) : packageEnd(item).toLowerCase();
  return [packageLabel(item.package), rest].filter(Boolean).join(", ");
}
