import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "./mealAccess";

/** `initial` là bản vừa nhận từ lần lưu trước, hiện ngay trong lúc tải lại. */
export function useClientRead<T>(key: (number | string)[], load: () => Promise<T>, initial?: T) {
  const { profile } = useMember();
  const query = useQuery({
    queryKey: ["coach-clients", profile.id, ...key], queryFn: load,
    networkMode: "always", gcTime: 0, refetchOnMount: "always", initialData: initial,
  });
  useMealAccessError(query.error);
  return query;
}
