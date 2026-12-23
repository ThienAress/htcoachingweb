import type { WorkoutPlan } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page, Skeleton } from "../src/ui/controls";
import { dayTitle } from "../src/ui/dates";
import { Header } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { monday, trainerLabel } from "../src/workouts/labels";
import { WorkoutDetail } from "../src/workouts/WorkoutDetail";

function PlanHeader({ plan }: { plan: WorkoutPlan }) {
  const c = useTheme();
  const { profile, session } = useMember();
  const start = monday(plan.dateKey);
  const week = useQuery({
    ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => session.workouts.week(start),
    enabled: plan.status === "published",
  });
  const bookings = readable(week)?.items.filter(item =>
    item.occurrenceDateKey === plan.dateKey && item.status === "scheduled" && item.trainerName === plan.trainerName);
  const time = bookings?.length === 1 ? bookings[0]?.startTime : undefined;
  const day = dayTitle.format(new Date(plan.dateKey + "T00:00:00Z"));
  const trainer = trainerLabel(plan.trainerName);
  const assessed = !!plan.overallAssessment || plan.sections.some(section => section.exercises.some(item =>
    item.assessment || item.setsAssessment || item.repsAssessment || item.tempoAssessment || item.failReason));
  const subtitle = plan.status === "completed"
    ? ["Đã tập", assessed ? (trainer || "HLV") + " đã chấm" : trainer].filter(Boolean).join(", ")
    : [[plan.exerciseCount + " bài", time].filter(Boolean).join(", "), trainer].filter(Boolean).join(" cùng ");

  return (
    <>
      <Header ink title={day[0]?.toUpperCase() + day.slice(1)} titleStyle={[type.body, { color: c.silver }]} />
      <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <Text accessibilityRole="header" style={[type.screen, { color: c.white, fontSize: 38, lineHeight: 50 }]}>
          {plan.title}
        </Text>
        <Text style={[type.body, { color: c.silver }]}>{subtitle}</Text>
        {!!plan.trainerNote && (
          <Text style={[type.body, { color: c.white, backgroundColor: c.ink3, paddingVertical: 12,
            paddingHorizontal: 14, marginTop: 14, borderRadius: 14 }]}>{plan.trainerNote}</Text>
        )}
      </View>
    </>
  );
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
        {plan && <WorkoutDetail plan={plan} customer limit={height + offset + 100} />}
      </View>
    </Page>
  );
}
