import { useInfiniteQuery } from "@tanstack/react-query";
import Plus from "lucide-react-native/icons/plus";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Published } from "../progress/AssessmentReport";
import { useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { QueryContent } from "../ui/QueryContent";
import { Header } from "../ui/Surfaces";
import { AssessmentForm } from "./AssessmentForm";
import type { SelectedClient } from "./ClientProfile";
import { useMealAccessError } from "./mealAccess";
import { useMeasureWork } from "./measureWork";

type Props = { client: SelectedClient; close: () => void; onEdit: (editing: boolean) => void };

export function ClientAssessments(props: Props) {
  const { work } = useMeasureWork();
  const { client, onEdit } = props;
  const [entering, setEntering] = useState(work?.client.id === client.id);
  const [message, setMessage] = useState<string>();
  // Đang nhập thì mất mạng không đóng hồ sơ.
  useEffect(() => {
    onEdit(entering);
    return () => onEdit(false);
  }, [entering, onEdit]);
  if (entering) return (
    <AssessmentForm client={client} close={sent => {
      setMessage(sent);
      setEntering(false);
    }} />
  );
  return <Results {...props} message={message} enter={() => setEntering(true)} />;
}

function Results({ client: { id: clientId }, close, message, enter }: Props & { message?: string; enter: () => void }) {
  const { session, profile } = useMember();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const query = useInfiniteQuery({
    queryKey: ["coach-clients", profile.id, clientId, "composition"],
    initialPageParam: 1, networkMode: "always", gcTime: 0, refetchOnMount: "always",
    queryFn: ({ pageParam }) => session.coachClients.assessments(clientId, pageParam),
    getNextPageParam: page => page.page * page.limit < page.total ? page.page + 1 : undefined,
  });
  useMealAccessError(query.error);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Thành phần cơ thể" backLabel="Quay lại hồ sơ" onBack={close} style={{ flexWrap: "wrap", paddingRight: 20 }} actions={(
        <Action small tone="primary" label={width / fontScale < 360 ? "Nhập" : "Nhập số đo"} accessibilityLabel="Nhập số đo" icon={<Plus size={18} color={c.onPrimary} />} onPress={enter} />
      )} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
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
