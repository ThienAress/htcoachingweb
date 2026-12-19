import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Published } from "../progress/AssessmentReport";
import { type } from "../theme";
import { Action, Page } from "../ui/controls";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { displayDay, planStatus } from "../workouts/labels";
import { WorkoutDetail } from "../workouts/WorkoutDetail";
import { useClientRead } from "./clientQueries";
import { useMealAccessError } from "./mealAccess";

type Props = { clientId: string; close: () => void };

function Plan({ clientId, planId, close }: Props & { planId: string }) {
  const { session } = useMember();
  const query = useClientRead([clientId, "plan", planId], () => session.coachClients.plan(clientId, planId));
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Action label="Danh sách giáo án" onPress={close} />
      <QueryContent query={query} loading="Đang tải giáo án…">
        {plan => <WorkoutDetail plan={plan} customer={false} />}
      </QueryContent>
    </Page>
  );
}

function PlanList({ clientId, close, page, setPage, open }: Props & {
  page: number; setPage: (page: number) => void; open: (planId: string) => void;
}) {
  const { session } = useMember();
  const query = useClientRead([clientId, "plans", page], () => session.coachClients.plans(clientId, page));
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Action label="Quay lại hồ sơ" onPress={close} />
      <Text style={type.screen} accessibilityRole="header">Giáo án đã giao</Text>
      <QueryContent query={query} loading="Đang tải danh sách giáo án…">
        {({ items, total, limit }) => (
          <>
            {!items.length && <Text style={type.body}>Chưa có giáo án đã giao.</Text>}
            {items.map(plan => (
              <View key={plan.id} style={layout.card}>
                <Text style={layout.accent}>{displayDay(plan.dateKey)} · {planStatus[plan.status]}</Text>
                <Text style={type.heading}>{plan.title}</Text>
                <Text style={type.body}>{plan.exerciseCount} bài tập</Text>
                <Action label="Xem giáo án" accessibilityLabel={"Xem giáo án " + plan.title}
                  disabled={query.isFetching} onPress={() => open(plan.id)} />
              </View>
            ))}
            <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} disabled={query.isFetching} onPage={setPage} />
          </>
        )}
      </QueryContent>
    </Page>
  );
}

export function ClientPlans({ clientId, close }: Props) {
  const [page, setPage] = useState(1);
  const [planId, open] = useState<string>();
  if (planId) return <Plan clientId={clientId} planId={planId} close={() => open(undefined)} />;
  return <PlanList key={page} clientId={clientId} page={page} setPage={setPage} open={open} close={close} />;
}

export function ClientAssessments({ clientId, close }: Props) {
  const { session, profile } = useMember();
  const query = useInfiniteQuery({
    queryKey: ["coach-clients", profile.id, clientId, "composition"],
    initialPageParam: 1, networkMode: "always", gcTime: 0, refetchOnMount: "always",
    queryFn: ({ pageParam }) => session.coachClients.assessments(clientId, pageParam),
    getNextPageParam: page => page.page * page.limit < page.total ? page.page + 1 : undefined,
  });
  useMealAccessError(query.error);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Action label="Quay lại hồ sơ" onPress={close} />
      <Text style={type.screen} accessibilityRole="header">Thành phần cơ thể</Text>
      <QueryContent query={query} loading="Đang tải kết quả đo…">
        {data => {
          const byWeek = new Map(data.pages.flatMap(page => page.items).map(item => [item.weekStartDateKey, item]));
          return (
            <>
              <Published items={[...byWeek.values()]} more={query.hasNextPage} />
              {query.hasNextPage && <Action label="Tải thêm lần đo" disabled={query.isFetching} busy={query.isFetchingNextPage}
                onPress={() => query.fetchNextPage({ cancelRefetch: false })} />}
            </>
          );
        }}
      </QueryContent>
    </Page>
  );
}
