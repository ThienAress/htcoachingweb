import { useInfiniteQuery } from "@tanstack/react-query";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Published } from "../progress/AssessmentReport";
import { Action, Page } from "../ui/controls";
import { QueryContent } from "../ui/QueryContent";
import { Header } from "../ui/Surfaces";
import { useMealAccessError } from "./mealAccess";

type Props = { clientId: string; close: () => void };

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
