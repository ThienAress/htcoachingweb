import { useQuery } from "@tanstack/react-query";
import type { OnlineWorkout } from "@htcoaching/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { StatusBanner } from "../src/journal/StatusBanner";
import { ReportComments } from "../src/meals/MealComments";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page, Skeleton } from "../src/ui/controls";
import { Header } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { trainerLabel } from "../src/workouts/labels";
import { dayKey, isDone } from "../src/workouts/onlineDay";
import { OnlineExerciseCard } from "../src/workouts/OnlineExerciseCard";
import { WorkoutHero } from "../src/workouts/WorkoutHero";

function Exercises({ day }: { day: OnlineWorkout }) {
  const c = useTheme();
  /** Bài đang mở. Chưa chọn thì mở bài đầu tiên chưa tập, chuỗi rỗng là đã thu gọn hết. */
  const [picked, setPicked] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const { dateKey, exercises, completed } = day;
  const first = exercises.find(item => !isDone(item));
  const open = picked ?? first?.id;
  return (
    <View style={{ gap: 12 }}>
      {completed ? <StatusBanner title="Bạn đã tập xong buổi này" hint="HLV đã nhận đủ video của các bài." /> : (
        <Text style={[type.body, { color: c.text, paddingHorizontal: 4 }]}>
          Tập lần lượt từng bài. Gửi video xong bài này thì bài tiếp theo sẽ mở.
        </Text>
      )}
      {!!notice && <Notice>{notice}</Notice>}
      {exercises.map((item, index) => {
        const before = isDone(item) ? undefined : exercises.slice(0, index).find(previous => !isDone(previous));
        const next = exercises[index + 1];
        return (
          <OnlineExerciseCard key={item.id} day={{ dateKey, gone: setNotice }} item={item} number={index + 1} open={open === item.id}
            after={before?.name} toggle={opened => { setNotice(undefined); setPicked(opened ? item.id : ""); }}
            next={isDone(item) && next && next === first ? () => setPicked(next.id) : undefined} />
        );
      })}
    </View>
  );
}

export default function OnlineWorkoutScreen() {
  const { dateKey } = useLocalSearchParams<{ dateKey: string }>();
  const { profile, session } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: dayKey(profile.id, dateKey), queryFn: () => session.onlineWorkouts.read(dateKey),
  });
  const day = readable(query);
  const count = day?.exercises.length;
  const trainer = trainerLabel(day?.coachName ?? "");
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()} hero={day ? (
      <WorkoutHero dateKey={dateKey} title={day.title} note={day.note}
        subtitle={[trainer, day.exercises.filter(isDone).length + "/" + count + " bài đã tập"].filter(Boolean).join(", ")} />
    ) : (
      <>
        <Header title="Bài tập trong ngày" ink />
        {query.isPending && <View style={{ margin: 20 }}><Skeleton height={138} /></View>}
      </>
    )}>
      <View key={dateKey} style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 20 }}>
        <ReadStatus query={query} loading="Đang tải bài tập…" errorTitle="Chưa tải được bài tập" />
        {day === null && (
          <>
            <Text style={type.body}>HLV đã bỏ bài tập của ngày này.</Text>
            <Action label="Xem các ngày khác" onPress={() => router.replace("/online-workouts")} />
          </>
        )}
        {day && (
          <>
            <Exercises day={day} />
            <ReportComments key={day.id} targetId={day.id} online coachName={trainer} />
          </>
        )}
      </View>
    </Page>
  );
}
