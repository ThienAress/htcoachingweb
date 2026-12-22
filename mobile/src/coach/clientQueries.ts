import { useQuery } from "@tanstack/react-query";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "./mealAccess";

export function useClientRead<T>(key: (number | string)[], load: () => Promise<T>) {
  const { profile } = useMember();
  const query = useQuery({
    queryKey: ["coach-clients", profile.id, ...key], queryFn: load,
    networkMode: "always", gcTime: 0, refetchOnMount: "always",
  });
  useMealAccessError(query.error);
  return query;
}
