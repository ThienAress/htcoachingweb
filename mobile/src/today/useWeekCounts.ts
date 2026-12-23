import type { Today } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import type { DayCount } from "../ui/WeekStrip";
import { tasks } from "./Barbell";

// Không tạo truy vấn cho ngày chưa mở. Dùng cùng dữ liệu với thanh tạ trên Hôm nay.
export function useWeekCounts(profileId: string) {
  const client = useQueryClient();
  const counts: Record<string, DayCount> = {};
  for (const query of client.getQueryCache().findAll({ queryKey: ["today", profileId] })) {
    const day = query.state.data as Today | undefined;
    if (query.state.status !== "success" || !day?.capabilities?.canViewSources) continue;
    const { done, total, empty } = tasks(day);
    if (!empty) counts[day.dateKey] = { done, total };
  }
  return counts;
}
