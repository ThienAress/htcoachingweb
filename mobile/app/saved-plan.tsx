import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { PlanMeals } from "../src/nutrition/PlanMeals";
import { PlanActions, PlanTitle } from "../src/nutrition/SavedPlanTools";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Page } from "../src/ui/controls";
import { EnergyCard } from "../src/ui/Nutrition";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { useOffline } from "../src/ui/useOffline";

export default function SavedPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useMember();
  const offline = useOffline();
  const query = useQuery({
    ...sessionRead, queryKey: ["saved-plan", profile.id, id], queryFn: () => session.nutrition.plan(id),
  });
  const plan = readable(query);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Header title="Thực đơn đã lưu" />
      {(query.isPending || query.error) && (
        <View style={{ padding: 20 }}><ReadStatus query={query} loading="Đang tải thực đơn…" /></View>
      )}
      {plan && (
        <>
          <PlanTitle key={plan.id} plan={plan} offline={offline} />
          <Sheet one flat style={{ gap: 20 }}>
            <EnergyCard label="Tổng cả ngày" value={plan.totals} target={plan.target?.calories} />
            {plan.meals.length ? (
              <View style={{ marginTop: -12 }}><PlanMeals meals={plan.meals} /></View>
            ) : <Text style={type.body}>Thực đơn này chưa có bữa ăn.</Text>}
            <View style={{ gap: 12 }}>
              <Action label="Mở Bữa ăn để dùng" big tone="primary" onPress={() => router.navigate("/meals")} />
              <Text style={[type.small, { textAlign: "center" }]}>Trong Bữa ăn, chọn ngày rồi chọn thực đơn này.</Text>
            </View>
            <PlanActions key={plan.id} plan={plan} offline={offline} />
          </Sheet>
        </>
      )}
    </Page>
  );
}
