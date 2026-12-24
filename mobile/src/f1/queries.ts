import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "../coach/mealAccess";

/** Hồ sơ khách F1 có dữ liệu sức khỏe nên rời màn là bỏ, mở lại thì tải mới. */
export function useF1Read<T>(key: string[], load: () => Promise<T>, enabled = true, again?: (data?: T) => number | false) {
  const { profile } = useMember();
  const query = useQuery<T>({
    queryKey: ["f1-customers", profile.id, ...key], queryFn: load, enabled, networkMode: "always", gcTime: 0, refetchOnMount: "always",
    refetchInterval: again && (({ state }) => again(state.data)),
  });
  useMealAccessError(query.error);
  return query;
}

export function useF1List() {
  const { session } = useMember();
  return useF1Read(["list"], session.f1Customers.list);
}
