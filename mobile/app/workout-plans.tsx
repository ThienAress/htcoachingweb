import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type } from "../src/theme";
import { Catalog, sessionRead } from "../src/ui/Catalog";
import { layout } from "../src/ui/QueryContent";
import { Text } from "../src/ui/Text";
import { displayDay, planStatus } from "../src/workouts/labels";

export default function WorkoutPlans() {
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...sessionRead, queryKey: ["workout-plans", profile.id, page], queryFn: () => session.workouts.plans(page),
  });
  return (
    <Catalog title="Giáo án của tôi" empty="Chưa có giáo án được giao." query={query} onPage={setPage}
      renderItem={item => (
        <Pressable style={layout.card} accessibilityRole="button"
          accessibilityLabel={"Xem " + item.title + " ngày " + displayDay(item.dateKey)}
          onPress={() => router.push({ pathname: "/workout-plan", params: { id: item.id } })}>
          <Text style={layout.accent}>{displayDay(item.dateKey)} · {planStatus[item.status]}</Text>
          <Text style={type.heading}>{item.title}</Text>
          <Text style={type.body}>{item.trainerName} · {item.exerciseCount} bài tập</Text>
        </Pressable>
      )}
    />
  );
}
