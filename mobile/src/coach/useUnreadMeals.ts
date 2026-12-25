import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/member";

/** Số ngày ăn khách đã gửi mà HLV chưa xem, dùng cho chấm đỏ ở menu. */
export function useUnreadMeals() {
  const { profile, session, mealFeedEnabled } = useMember();
  const query = useQuery({
    queryKey: ["coach-meals", profile.id, "unread"], enabled: mealFeedEnabled, staleTime: 5 * 60_000,
    queryFn: async () => (await session.coachMeals.feed(1, { unread: true })).unread,
  });
  return mealFeedEnabled && !query.isError ? query.data ?? 0 : 0;
}
