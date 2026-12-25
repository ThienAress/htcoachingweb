import Plus from "lucide-react-native/icons/plus";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { Pager, QueryContent } from "../ui/QueryContent";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay } from "../workouts/labels";
import { WorkoutDate } from "../workouts/WorkoutDate";
import { WorkoutTag } from "../workouts/WorkoutTag";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { OnlineDayForm } from "./OnlineDayForm";
import { useKeptForm } from "./formWork";
import { useOnlineWork } from "./onlineWork";

type Props = {
  client: SelectedClient; close: () => void; onEdit: (editing: boolean) => void;
  /** Ngày mở thẳng để soạn từ hồ sơ. Bấm quay lại thì về hồ sơ. */
  day?: string;
};

/** Bài tập trực tuyến theo ngày của một khách, như trang "Coach Online" trên web. */
export function OnlineDays({ client, close, onEdit, day }: Props) {
  const { work } = useOnlineWork();
  const editingExercise = useKeptForm("onlineExercise").opened;
  const [open, setOpen] = useState([work && { client: work.client, day: work.dateKey }, editingExercise]
    .find(item => item?.client.id === client.id)?.day ?? day);
  const [direct, setDirect] = useState(!!day);
  const [message, setMessage] = useState<string>();
  const editing = !!open;
  // Đang soạn thì mất mạng không đóng hồ sơ.
  useEffect(() => {
    onEdit(editing);
    return () => onEdit(false);
  }, [editing, onEdit]);
  if (open) return (
    <OnlineDayForm client={client} initial={open} backLabel={direct ? "Quay lại hồ sơ" : "Quay lại danh sách ngày"} close={done => {
      if (direct && !done) return close();
      setDirect(false);
      setMessage(done);
      setOpen(undefined);
    }} />
  );
  return <DayList client={client} close={close} message={message} open={dateKey => { setMessage(undefined); setOpen(dateKey); }} />;
}

function DayList({ client, close, message, open }: Pick<Props, "client" | "close"> & { message?: string; open: (dateKey: string) => void }) {
  const { session: { coachOnline } } = useMember();
  const c = useTheme();
  const today = useVietnamToday();
  const { width, fontScale } = useWindowDimensions();
  const [page, setPage] = useState(1);
  const query = useClientRead([client.id, "online", "list", page], () => coachOnline.list(client.id, page));
  /** Buổi mới gợi ý ngày gần nhất chưa có bài. */
  function compose() {
    const taken = new Set(query.data?.items.map(({ dateKey }) => dateKey));
    let next = today;
    while (taken.has(next)) next = shiftDateKey(next, 1);
    open(next);
  }
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Bài tập trực tuyến" backLabel="Quay lại hồ sơ" onBack={close} style={{ flexWrap: "wrap", paddingRight: 20 }} actions={(
        <Action small tone="primary" label={width / fontScale < 380 ? "Soạn" : "Soạn bài"} accessibilityLabel="Soạn bài"
          disabled={!query.data} icon={<Plus size={18} color={query.data ? c.onPrimary : c.secondary} />} onPress={compose} />
      )} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải bài tập trực tuyến…">
          {({ items, total, limit }) => (
            <>
              <Text style={[type.body, styles.edge]}>
                {total ? "Các ngày bạn đã giao cho " + client.name + "." : "Chưa giao ngày nào cho " + client.name + ". Bấm Soạn bài để bắt đầu."}
              </Text>
              {items.length > 0 && (
                <Sheet>
                  {items.map(({ dateKey, title, completed, exerciseCount, completedCount }, index) => (
                    <ListRow key={dateKey} divider={index > 0} title={title} leading={<WorkoutDate day={dateKey} />}
                      hint={completedCount ? completedCount + "/" + exerciseCount + " bài đã tập" : exerciseCount + " bài"}
                      label={"Mở bài ngày " + displayDay(dateKey) + ", " + title + (completed ? ", hoàn thành" : ", chưa xong")}
                      trailing={<WorkoutTag inline check={completed} label={completed ? "Hoàn thành" : "Chưa xong"} tone={completed ? "pass" : "assigned"} />}
                      onPress={() => open(dateKey)} />
                  ))}
                </Sheet>
              )}
              <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
            </>
          )}
        </QueryContent>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingHorizontal: 16, paddingTop: 4 },
  edge: { paddingHorizontal: 4 },
});
