import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import { type ScrollView, View, useWindowDimensions } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page } from "../src/ui/controls";
import { Pager } from "../src/ui/QueryContent";
import { Header, ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { displayDay, trainerLabel } from "../src/workouts/labels";
import { WorkoutDate } from "../src/workouts/WorkoutDate";
import { WorkoutTag } from "../src/workouts/WorkoutTag";

export default function WorkoutPlans() {
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const inline = width / fontScale >= 380;
  const query = useQuery({
    ...sessionRead, queryKey: ["workout-plans", profile.id, page], queryFn: () => session.workouts.plans(page),
  });
  const data = readable(query);

  function changePage(next: number) {
    scroll.current?.scrollTo({ y: 0, animated: false });
    setPage(next);
  }

  return (
    <Page tab edge scrollRef={scroll} refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Header title="Giáo án của tôi" />
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 16 }}>
        <ReadStatus query={query} loading="Đang tải danh sách…" errorTitle="Chưa tải được danh sách giáo án" />
        {data && (
          <>
            {!data.items.length && <Text style={[type.body, { color: c.text }]}>Chưa có giáo án được giao.</Text>}
            <Sheet style={{ borderRadius: 22 }}>
              {data.items.map((item, index) => {
                const completed = item.status === "completed";
                const status = <WorkoutTag label={completed ? "Hoàn thành" : "Đã giao"}
                  tone={completed ? "pass" : "assigned"} inline={inline} />;
                return (
                  <ListRow key={item.id} divider={index > 0} title={item.title} style={{ minHeight: 80 }}
                    label={"Xem " + item.title + " ngày " + displayDay(item.dateKey)}
                    hint={[trainerLabel(item.trainerName), item.exerciseCount + "\u00a0bài"].filter(Boolean).join(", ")}
                    leading={<WorkoutDate day={item.dateKey} />} trailing={inline && status}
                    onPress={() => router.push({ pathname: "/workout-plan", params: { id: item.id } })}>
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
