import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "../coach/mealAccess";

/** Hồ sơ khách F1 có dữ liệu sức khỏe nên rời màn là bỏ, mở lại thì tải mới. */
export function useF1Read<T>(key: string[], load: () => Promise<T>, enabled = true) {
  const { profile } = useMember();
  const query = useQuery({
    queryKey: ["f1-customers", profile.id, ...key], queryFn: load, enabled, networkMode: "always", gcTime: 0, refetchOnMount: "always",
  });
  useMealAccessError(query.error);
  return query;
}

export function useF1List() {
  const { session } = useMember();
  return useF1Read(["list"], session.f1Customers.list);
}
