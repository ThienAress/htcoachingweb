import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Published } from "../progress/AssessmentReport";
import { type } from "../theme";
import { Action, Page } from "../ui/controls";
import { Pager, QueryContent } from "../ui/QueryContent";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutDate } from "../workouts/WorkoutDate";
import { WorkoutDetail } from "../workouts/WorkoutDetail";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { useClientRead } from "./clientQueries";
import { useMealAccessError } from "./mealAccess";

type Props = { clientId: string; close: () => void };

function Plan({ clientId, planId, close }: Props & { planId: string }) {
  const { session } = useMember();
  const query = useClientRead([clientId, "plan", planId], () => session.coachClients.plan(clientId, planId));
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Giáo án" backLabel="Danh sách giáo án" onBack={close} />
      <View style={styles.body}>
        <QueryContent query={query} loading="Đang tải giáo án…">
          {plan => <WorkoutDetail plan={plan} customer={false} />}
        </QueryContent>
      </View>
    </Page>
  );
}

function PlanList({ clientId, close, page, setPage, open }: Props & {
  page: number; setPage: (page: number) => void; open: (planId: string) => void;
}) {
  const { session } = useMember();
  const query = useClientRead([clientId, "plans", page], () => session.coachClients.plans(clientId, page));
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Giáo án đã giao" backLabel="Quay lại hồ sơ" onBack={close} />
      <View style={styles.body}>
        <QueryContent query={query} loading="Đang tải danh sách giáo án…">
          {({ items, total, limit }) => (
            <>
              {!items.length && <Text style={[type.body, { paddingHorizontal: 4 }]}>Chưa có giáo án đã giao.</Text>}
              <Sheet>
                {items.map((plan, index) => (
                  <ListRow key={plan.id} divider={index > 0} title={plan.title} hint={plan.exerciseCount + " bài tập"}
                    label={"Xem giáo án " + plan.title} leading={<WorkoutDate day={plan.dateKey} />}
                    trailing={plan.status === "completed" ? <WorkoutTag inline label="Hoàn thành" tone="pass" />
                      : <WorkoutTag inline label="Đã giao" tone="assigned" />}
                    disabled={query.isFetching} onPress={() => open(plan.id)} />
                ))}
              </Sheet>
              <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} disabled={query.isFetching} onPage={setPage} />
            </>
          )}
        </QueryContent>
      </View>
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
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Thành phần cơ thể" backLabel="Quay lại hồ sơ" onBack={close} />
      <View style={styles.body}>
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
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
});
