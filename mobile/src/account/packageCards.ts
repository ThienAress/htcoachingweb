import type { Packages, SubscriptionPackage, TrainingPackage } from "@htcoaching/contracts";
import { vietnamDateKey } from "../ui/dates";
import { displayDay } from "../workouts/labels";

type Tag = { label: string; tone: "pass" | "fail" };
export type PackageCard = {
  id: string; group: "waiting" | "active" | "ended"; title: string; hint: string; brief?: string; tag?: Tag;
  used?: { percent: number; label: string }; rows?: [string, string][];
};

const dayOf = (at: string) => vietnamDateKey(new Date(at));
const onDay = (text: string, at: string | null) => at ? text + " ngày " + displayDay(dayOf(at)) : text;
const daysTo = (at: string, today: string) => Math.max(0, Math.round((Date.parse(dayOf(at)) - Date.parse(today)) / 86_400_000));

function trainingCard(item: TrainingPackage): PackageCard {
  const { id, name: title, coachName, state, sessions, totalSessions, createdAt, endAt } = item;
  const coach = coachName ? "HLV " + coachName : "";
  if (state === "pending") return {
    id, group: "waiting", title, hint: onDay("Đăng ký", createdAt), brief: "chờ xác nhận", tag: { label: "Chờ xác nhận", tone: "fail" },
  };
  if (state !== "active") {
    const end = onDay(state === "cancelled" ? "Đã hủy" : sessions === 0 ? "Tập đủ" : "Kết thúc", endAt);
    return { id, group: "ended", title, hint: coach ? coach + ", " + end.toLowerCase() : end };
  }
  const done = totalSessions && sessions !== null && sessions <= totalSessions ? totalSessions - sessions : undefined;
  return {
    id, group: "active", title, hint: coach, brief: sessions === null ? "đang dùng" : "còn " + sessions + " buổi",
    tag: { label: sessions === null ? "Đang dùng" : "Còn " + sessions + " buổi", tone: "pass" },
    used: done === undefined ? undefined
      : { percent: Math.round(done / totalSessions! * 100), label: "Đã tập " + done + " trong " + totalSessions + " buổi" },
  };
}

const cycles = { trial: "Dùng thử", month: "Tính theo tháng", year: "Tính theo năm" };
const endings = { expired: "Hết hạn", cancelled: "Đã hủy", replaced: "Đổi sang gói khác" };

function planCard(prefix: string, item: SubscriptionPackage, today: string): PackageCard {
  const { id, name, billingCycle, state, endAt } = item;
  const title = prefix + " " + name;
  if (state !== "active" || !endAt) return { id, group: "ended", title, hint: onDay(state === "active" ? "Đang dùng" : endings[state], endAt) };
  const left = daysTo(endAt, today);
  const label = left ? "Còn " + left + " ngày" : "Hết hạn hôm nay";
  return {
    id, group: "active", title, hint: cycles[billingCycle], brief: label.toLowerCase(), tag: { label, tone: left < 7 ? "fail" : "pass" },
    rows: [
      ["Dùng đến", displayDay(dayOf(endAt))],
      ...("maxClients" in item ? [["Số khách tối đa", String(item.maxClients)], ["Khu Khách F1", item.f1 ? "Có" : "Không"]] as [string, string][] : []),
    ],
  };
}

/** Khách thấy gói tập và HT Fitness+. Khu HLV chỉ thấy gói HLV của chính mình. */
export function packageCards(data: Packages, coach: boolean, today: string) {
  return coach ? data.coach.map(item => planCard("Gói HLV", item, today))
    : [...data.training.map(trainingCard), ...data.fitness.map(item => planCard("HT Fitness+", item, today))];
}

/** Dòng phụ ngắn trong Tài khoản. */
export function packageHint(cards: PackageCard[]) {
  const card = cards.find(({ group }) => group === "active") ?? cards.find(({ group }) => group === "waiting");
  return card && card.title + ", " + card.brief;
}
