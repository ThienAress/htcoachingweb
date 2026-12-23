import type { PlannedMeal } from "@htcoaching/contracts";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { amount, MacroLabels } from "../ui/Nutrition";
import { Text } from "../ui/Text";

function Breakdown({ meal, divider }: { meal: PlannedMeal; divider: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const c = useTheme();
  const Icon = expanded ? ChevronUp : ChevronDown;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityHint={expanded ? "Thu gọn dinh dưỡng" : "Xem đạm, tinh bột và chất béo"}
      onPress={() => setExpanded(!expanded)}
      style={({ pressed }) => [styles.meal, divider && { borderTopWidth: 1, borderColor: c.border },
        pressed && { opacity: 0.75 }]}>
      <View style={styles.row}>
        <Text style={[type.label, { flexShrink: 1 }]}>{meal.name}</Text>
        <View style={styles.energy}>
          <Text style={[type.label, { fontSize: 15, flexShrink: 1 }]}>{amount(meal.totals.calories)} kcal</Text>
          <Icon size={16} color={c.secondary} />
        </View>
      </View>
      {meal.foods.map(food => (
        <View key={food.foodId} style={styles.row}>
          <Text style={[type.body, { color: c.secondary, flexShrink: 1 }]}>{food.label}</Text>
          <Text style={[type.body, { color: c.secondary }]}>{amount(food.amountGrams)} g</Text>
        </View>
      ))}
      {expanded && <View style={{ paddingTop: 8 }}><MacroLabels value={meal.totals} /></View>}
    </Pressable>
  );
}

export function PlanMeals({ meals }: { meals: PlannedMeal[] }) {
  return (
    <View>
      {meals.map((meal, i) => <Breakdown key={meal.key} meal={meal} divider={i > 0} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  meal: { paddingVertical: 16, minHeight: 54 },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  energy: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
});
