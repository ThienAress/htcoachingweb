import type { WorkoutPlan } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page, Skeleton } from "../src/ui/controls";
import { Header } from "../src/ui/Surfaces";
import { monday, trainerLabel } from "../src/workouts/labels";
import { WorkoutDetail } from "../src/workouts/WorkoutDetail";
import { WorkoutHero } from "../src/workouts/WorkoutHero";

function PlanHeader({ plan }: { plan: WorkoutPlan }) {
  const { profile, session } = useMember();
  const start = monday(plan.dateKey);
  const week = useQuery({
    ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => session.workouts.week(start),
    enabled: plan.status === "published",
  });
  const bookings = readable(week)?.items.filter(item =>
    item.occurrenceDateKey === plan.dateKey && item.status === "scheduled" && item.trainerName === plan.trainerName);
  const time = bookings?.length === 1 ? bookings[0]?.startTime : undefined;
  const trainer = trainerLabel(plan.trainerName);
  const assessed = !!plan.overallAssessment || plan.sections.some(section => section.exercises.some(item =>
    item.assessment || item.setsAssessment || item.repsAssessment || item.tempoAssessment || item.failReason));
  const subtitle = plan.status === "completed"
    ? ["Đã tập", assessed ? (trainer || "HLV") + " đã chấm" : trainer].filter(Boolean).join(", ")
    : [[plan.exerciseCount + " bài", time].filter(Boolean).join(", "), trainer].filter(Boolean).join(" cùng ");

  return <WorkoutHero dateKey={plan.dateKey} title={plan.title} subtitle={subtitle} note={plan.trainerNote} />;
}

export default function WorkoutPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, session } = useMember();
  const { height } = useWindowDimensions();
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    ...sessionRead, queryKey: ["workout-plan", profile.id, id], queryFn: () => session.workouts.plan(id),
  });
  const plan = readable(query);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}
      onScroll={event => setOffset(Math.floor(event.nativeEvent.contentOffset.y / 100) * 100)}
      hero={plan ? <PlanHeader plan={plan} /> : (
        <>
          <Header title="Giáo án" ink />
          {query.isPending && <View style={{ margin: 20 }}><Skeleton height={138} /></View>}
        </>
      )}>
      <View key={id} style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        {(query.isPending || query.error) && (
          <View style={{ marginTop: 22 }}><ReadStatus query={query} loading="Đang tải giáo án…" errorTitle="Chưa tải được giáo án" /></View>
        )}
        {plan && <WorkoutDetail plan={plan} limit={height + offset + 100} />}
      </View>
    </Page>
  );
}
