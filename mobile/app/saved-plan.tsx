import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { Totals } from "../src/meals/MealList";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";

export default function SavedPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: ["saved-plan", profile.id, id], queryFn: () => session.nutrition.plan(id),
  });
  const plan = readable(query);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <TrackingHeader title="Thực đơn đã lưu" />
      <ReadStatus query={query} loading="Đang tải thực đơn…" />
      {plan && (
        <>
          <View style={layout.card}>
            <Text style={type.title}>{plan.title}</Text>
            {plan.target?.calories != null && <Text style={type.small}>Mục tiêu {plan.target.calories} kcal</Text>}
            <Text style={type.label}>Tổng các bữa</Text>
            <Totals value={plan.totals} />
          </View>
          {!plan.meals.length && <Text style={type.body}>Thực đơn này chưa có bữa ăn.</Text>}
          {plan.meals.map(meal => (
            <View key={meal.key} style={layout.card}>
              <Text style={type.heading}>{meal.name}</Text>
              {meal.foods.map(food => <Text style={type.body} key={food.foodId}>{food.label} · {food.amountGrams} g</Text>)}
              <Totals value={meal.totals} />
            </View>
          ))}
          <Text style={type.small}>Trong Bữa ăn, chọn ngày rồi nhấn “Chọn thực đơn đã lưu” để áp dụng.</Text>
          <Action label="Mở Bữa ăn" onPress={() => router.navigate("/meals")} />
        </>
      )}
    </Page>
  );
}
