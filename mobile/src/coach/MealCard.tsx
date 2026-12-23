import type { CoachMealSummary } from "@htcoaching/contracts";
import { Image } from "expo-image";
import Utensils from "lucide-react-native/icons/utensils";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { displayDay } from "../workouts/labels";
import { dayHeading } from "./time";

const ratios = [2.2, 1.55, 1];

function Photo({ photo, ratio }: { photo: CoachMealSummary["photos"][number]; ratio: number }) {
  const c = useTheme();
  const [failed, setFailed] = useState("");
  return (
    <View style={[styles.photo, { aspectRatio: ratio, backgroundColor: c.muted }]}>
      {failed === photo.url ? <Utensils size={26} color={c.secondary} /> : (
        <Image source={{ uri: photo.url }} contentFit="cover" cachePolicy="memory" recyclingKey={photo.id}
          style={StyleSheet.absoluteFill} onError={() => setFailed(photo.url)} />
      )}
    </View>
  );
}

export function MealCard({ item, today, open }: { item: CoachMealSummary; today: string; open: () => void }) {
  const c = useTheme();
  const status = item.isRead === null ? "" : item.isRead ? "Đã xem" : "Chưa xem";
  const meals = item.meals.join(", ");
  const { calories, protein } = item.dailyTotals;
  const energy = calories > 0 ? amount(calories) + " kcal, đạm " + amount(protein) + " g" : "";
  return (
    <Pressable accessibilityRole="button" onPress={open} accessibilityLabel={[
      "Xem bữa ăn của " + item.clientName + " ngày " + displayDay(item.dateKey), status, meals, energy,
    ].filter(Boolean).join(", ")} style={({ pressed }) => [styles.card, { backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 }]}>
      <View style={styles.head}>
        <Avatar name={item.clientName} size={40} />
        <View style={styles.name}>
          <Text style={[type.label, { color: c.text }]}>{item.clientName}</Text>
          <Text style={type.small}>{dayHeading(displayDay(item.dateKey), today)}, {item.meals.length} bữa</Text>
        </View>
        {item.isRead === false && (
          <View style={[styles.tag, { backgroundColor: c.tint }]}><Text style={[type.caption, { color: c.onTint }]}>{status}</Text></View>
        )}
        {item.isRead && <Text style={type.small}>{status}</Text>}
      </View>
      {item.photos.length > 0 ? (
        <View style={styles.photos}>
          {item.photos.map(photo => <Photo key={photo.id} photo={photo} ratio={ratios[item.photos.length - 1] ?? 1} />)}
        </View>
      ) : <Text style={[type.body, { color: c.text }]}>{meals}</Text>}
      {!!energy && <Text style={[type.body, { color: c.secondary }]}>{energy}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 48, borderRadius: 20, padding: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1, minWidth: 0 },
  tag: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  photos: { flexDirection: "row", gap: 8 },
  photo: { flex: 1, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
