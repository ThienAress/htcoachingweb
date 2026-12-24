import type { MealDay, PlannedMeal } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { CatalogPicker } from "./fields";
import { amount } from "../ui/Nutrition";
import { Sheet } from "../ui/Surfaces";
import { MealRow } from "./MealRow";
import { Totals } from "./MealList";
import { Text } from "../ui/Text";

type Props = {
  day: MealDay;
  available: PlannedMeal[];
  full: boolean;
  onAdd: (meal: PlannedMeal) => void;
};

export function PlannedRows({ day, available, full, onAdd }: Props) {
  const c = useTheme();
  return available.map(meal => (
    <MealRow planned key={meal.key}>
      <Text style={[type.label, { fontSize: 17, lineHeight: 24 }]}>{meal.name}</Text>
      <Text style={[type.body, { color: c.secondary }]}>
        Thực đơn: {[...meal.foods.map(food => food.label + " " + amount(food.amountGrams) + " g"), amount(meal.totals.calories) + " kcal"].join(", ")}
      </Text>
      {day.canEdit && <Action label="Ghi bữa này" small tone="link" accessibilityLabel={"Ghi " + meal.name}
        disabled={full} onPress={() => onAdd(meal)} style={{ alignSelf: "flex-start" }} />}
    </MealRow>
  ));
}

export function MealPlan({ day, pending }: Pick<Props, "day"> & { pending: boolean }) {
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
    <Sheet style={{ padding: 16, gap: 12 }}>
      <Text style={type.heading} accessibilityRole="header">{plan?.title ?? "Thực đơn"}</Text>
      {plan ? (
        <>
          <Text style={type.small}>Mục tiêu trong ngày</Text>
          <Totals value={plan.totals} />
          {day.canEdit && <Action label="Gỡ thực đơn" disabled={disabled} onPress={() => setSelecting(true)} />}
          {selecting && (
            <>
              <Text style={type.body}>Gỡ thực đơn khỏi ngày này?</Text>
              <View style={layout.row}>
                <Action label="Hủy" disabled={disabled} onPress={() => setSelecting(false)} />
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
    </Sheet>
  );
}
