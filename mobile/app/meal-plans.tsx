import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type } from "../src/theme";
import { Catalog, sessionRead } from "../src/ui/Catalog";
import { Action } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";

export default function SavedPlans() {
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...sessionRead, queryKey: ["meal-options", profile.id, "plans", "catalog", page],
    queryFn: () => session.meals.plans(page),
  });
  return (
    <Catalog title="Thực đơn" query={query} empty="Bạn chưa lưu thực đơn nào." onPage={setPage}
      controls={(
        <View style={layout.stack}>
          <View style={layout.row}>
            <Action label="Tạo thực đơn" tone="primary" onPress={() => router.push("/meal-builder")} />
            <Action label="Tính TDEE" onPress={() => router.push("/tdee")} />
          </View>
          <Text style={type.heading} accessibilityRole="header">Thực đơn đã lưu</Text>
        </View>
      )}
      renderItem={plan => (
        <Action label={plan.title} accessibilityLabel={"Xem thực đơn " + plan.title}
          onPress={() => router.push({ pathname: "/saved-plan", params: { id: plan.id } })} />
      )}
    />
  );
}
