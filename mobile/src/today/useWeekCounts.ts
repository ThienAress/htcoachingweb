import type { Today } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { tasks } from "./Barbell";

// Không tạo truy vấn cho ngày chưa mở. Dùng cùng dữ liệu với thanh tạ trên Hôm nay.
export function useWeekCounts(profileId: string) {
  const client = useQueryClient();
  const counts: Record<string, number> = {};
  for (const query of client.getQueryCache().findAll({ queryKey: ["today", profileId] })) {
    const day = query.state.data as Today | undefined;
    if (query.state.status !== "success" || !day?.capabilities?.canViewSources) continue;
    const { done, empty } = tasks(day);
    if (!empty) counts[day.dateKey] = done;
  }
  return counts;
}
