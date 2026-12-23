import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { sessionRead } from "../ui/Catalog";

export function usePlanForDay(day?: string) {
  const { profile, session } = useMember();
  const cache = useQueryClient();
  return useQuery({
    ...sessionRead, queryKey: ["workout-plans", profile.id, "day", day], enabled: !!day,
    queryFn: async ({ signal }) => {
      // Máy chủ trả giáo án từ mới tới cũ. Dừng ngay khi qua ngày cần tìm.
      for (let page = 1; day && !signal.aborted; page++) {
        const result = await cache.fetchQuery({
          ...sessionRead, staleTime: 30_000, queryKey: ["workout-plans", profile.id, page], queryFn: () => session.workouts.plans(page),
        });
        const match = result.items.find(item => item.dateKey === day);
        if (match) return match;
        if (!result.items.length || page * result.limit >= result.total || result.items.at(-1)!.dateKey < day) break;
      }
      return null;
    },
  });
}
