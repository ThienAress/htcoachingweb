import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useMember } from "../src/auth/AuthGate";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page } from "../src/ui/controls";
import { TrackingHeader } from "../src/ui/Tracking";
import { WorkoutDetail } from "../src/workouts/WorkoutDetail";

export default function WorkoutPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, session } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: ["workout-plan", profile.id, id], queryFn: () => session.workouts.plan(id),
  });
  const plan = readable(query);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <TrackingHeader title="Giáo án" />
      <ReadStatus query={query} loading="Đang tải giáo án…" />
      {plan && <WorkoutDetail plan={plan} customer />}
    </Page>
  );
}
