import type { MealDay, PlannedMeal } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { color, space, type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { CatalogPicker } from "./fields";
import { Totals } from "./MealList";

type Props = {
  day: MealDay;
  available: PlannedMeal[];
  full: boolean;
  pending: boolean;
  onAdd: (meal: PlannedMeal) => void;
};

export function MealPlan({ day, available, full, pending, onAdd }: Props) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [selecting, setSelecting] = useState(false);
  const queryKey = ["meals", profile.id, day.dateKey];
  const assignment = useMutation({
    mutationFn: (id: string | null) => session.meals.assign(day.dateKey, {
      expectedRevision: day.revision, requestId: randomUUID(), savedMealPlanId: id,
    }),
    onSuccess: async data => {
      setSelecting(false);
      await cache.cancelQueries({ queryKey });
      cache.setQueryData(queryKey, data);
      void cache.invalidateQueries({ queryKey: ["today", profile.id, day.dateKey] });
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void cache.invalidateQueries({ queryKey });
    },
  });
  const disabled = pending || assignment.isPending;
  const plan = day.assignment;
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">{plan?.title ?? "Thực đơn"}</Text>
      {plan ? (
        <>
          <Text style={type.small}>Mục tiêu trong ngày</Text>
          <Totals value={plan.totals} />
          {plan.meals.map(meal => {
            const logged = !available.includes(meal);
            return (
              <View style={styles.meal} key={meal.key}>
                <Text style={type.label}>{meal.name}</Text>
                {meal.foods.map(item => (
                  <Text key={item.foodId} style={type.small}>{item.label} · {item.amountGrams} g</Text>
                ))}
                <Totals value={meal.totals} />
                {logged ? <Text style={layout.accent}>Đã ghi bữa</Text> : day.canEdit && (
                  <Action label="Ghi bữa này" accessibilityLabel={"Ghi " + meal.name} disabled={full || assignment.isPending}
                    onPress={() => onAdd(meal)} />
                )}
              </View>
            );
          })}
          {day.canEdit && <Action label="Gỡ thực đơn" disabled={disabled} onPress={() => setSelecting(true)} />}
          {selecting && (
            <>
              <Text style={type.body}>Gỡ thực đơn khỏi ngày này?</Text>
              <View style={layout.row}>
                <Action label="Huỷ" disabled={disabled} onPress={() => setSelecting(false)} />
                <Action label="Gỡ" tone="danger" busy={assignment.isPending} disabled={pending}
                  onPress={() => assignment.mutate(null)} />
              </View>
            </>
          )}
        </>
      ) : (
        <>
          <Text style={type.small}>Chưa có thực đơn áp dụng.</Text>
          {day.canEdit && <Action label={selecting ? "Đóng danh sách" : "Chọn thực đơn đã lưu"}
            onPress={() => setSelecting(!selecting)} disabled={disabled} />}
          {selecting && day.canEdit && <CatalogPicker kind="plans" disabled={disabled}
            onSelect={option => assignment.mutate(option.id)} />}
        </>
      )}
      {assignment.error ? <Notice>{userMessage(assignment.error)}</Notice> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  meal: { gap: space.sm, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: color.border },
});
