import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import { type ScrollView, useWindowDimensions, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page } from "../src/ui/controls";
import { Pager } from "../src/ui/QueryContent";
import { Header, ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { displayDay } from "../src/workouts/labels";
import { WorkoutDate } from "../src/workouts/WorkoutDate";
import { WorkoutTag } from "../src/workouts/WorkoutTag";

/** Các ngày HLV đã giao bài tập trực tuyến, như trang "Coach Online" trên web. */
export default function OnlineWorkouts() {
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const inline = width / fontScale >= 380;
  const query = useQuery({
    ...sessionRead, queryKey: ["online-workouts", profile.id, page], queryFn: () => session.onlineWorkouts.list(page),
  });
  const data = readable(query);

  function changePage(next: number) {
    scroll.current?.scrollTo({ y: 0, animated: false });
    setPage(next);
  }
  return (
    <Page tab edge scrollRef={scroll} refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Header title="Bài tập trực tuyến" />
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 16 }}>
        <ReadStatus query={query} loading="Đang tải danh sách…" errorTitle="Chưa tải được danh sách bài tập" />
        {data && (
          <>
            <Text style={[type.body, { color: c.text, paddingHorizontal: 4 }]}>
              {data.items.length ? "Tập theo bài HLV giao cho từng ngày, quay video để HLV xem kỹ thuật."
                : "HLV chưa giao bài tập trực tuyến nào cho bạn."}
            </Text>
            <Sheet style={{ borderRadius: 22 }}>
              {data.items.map(({ dateKey, title, completed, exerciseCount, completedCount }, index) => {
                const label = completed ? "Hoàn thành" : completedCount ? "Đang tập" : "Chưa tập";
                const status = <WorkoutTag label={label} tone={completed ? "pass" : "assigned"} inline={inline} />;
                return (
                  <ListRow key={dateKey} divider={index > 0} title={title} style={{ minHeight: 80 }}
                    label={"Xem " + title + " ngày " + displayDay(dateKey) + ", " + label.toLowerCase()}
                    hint={(completedCount ? completedCount + "/" : "") + exerciseCount + "\u00a0bài" + (completedCount ? " đã tập" : "")}
                    leading={<WorkoutDate day={dateKey} />} trailing={inline && status}
                    onPress={() => router.push({ pathname: "/online-workout", params: { dateKey } })}>
                    {!inline && <View style={{ marginTop: 6 }}>{status}</View>}
                  </ListRow>
                );
              })}
            </Sheet>
            <Pager page={data.page} count={Math.ceil(data.total / data.limit)} onPage={changePage} />
          </>
        )}
      </View>
    </Page>
  );
}
