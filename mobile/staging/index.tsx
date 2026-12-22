import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Calculator from "lucide-react-native/icons/calculator";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChefHat from "lucide-react-native/icons/chef-hat";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { color, radius, size, space, type } from "../src/theme";
import { CatalogImage } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { Action, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { wordmark } from "../src/ui/welcomeArt";

type CollectionProps = {
  title: string;
  route: "/exercises" | "/recipes";
  image?: string | null;
  total?: number;
  failed: boolean;
};

function Collection({ title, route, image, total, failed }: CollectionProps) {
  const exercise = route === "/exercises";
  const Icon = exercise ? Dumbbell : ChefHat;
  const count = total?.toLocaleString("vi-VN");
  const caption = count ? count + (exercise ? " bài tập" : " công thức") : "Đang tải…";
  return (
    <Pressable accessibilityLabel={title} accessibilityRole="button" onPress={() => router.navigate(route)}
      style={({ pressed }) => [styles.collection, pressed && styles.pressed]}>
      <View style={[styles.preview, exercise && styles.exercise]}>
        <CatalogImage uri={image} style={StyleSheet.absoluteFill} contentFit={exercise ? "contain" : "cover"}
          fallback={<Icon size={36} color={color.primary} />} />
      </View>
      <View style={styles.description}>
        <Text style={type.heading}>{title}</Text>
        <Text style={type.small} accessibilityLiveRegion="polite">
          {failed ? "Mở để thử tải lại" : caption}
        </Text>
      </View>
      <ChevronRight size={size.icon} color={color.primary} />
    </Pressable>
  );
}

export default function StagingHome() {
  const { cacheKey, workouts, nutrition } = useCatalog();
  const exercises = useQuery({
    queryKey: ["exercises", cacheKey, 1, {}], queryFn: () => workouts.exercises(1, {}),
  });
  const recipes = useQuery({
    queryKey: ["recipes", cacheKey, 1, {}], queryFn: () => nutrition.recipes({}, 1),
  });
  const [slow, setSlow] = useState(false);
  const waiting = exercises.isPending || recipes.isPending;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 8_000);
    return () => clearTimeout(timer);
  }, [waiting]);

  async function refresh() {
    await Promise.all([workouts.refreshExercises?.() ?? exercises.refetch(), recipes.refetch()]);
  }

  return (
    <Page tab refreshing={exercises.isRefetching || recipes.isRefetching} onRefresh={refresh}>
      <View style={layout.row}>
        <View accessible accessibilityLabel="HT Coaching" accessibilityRole="image">
          <SvgXml xml={wordmark} width={175} height={28} />
        </View>
        <Text style={styles.staging}>Staging</Text>
      </View>
      <View style={layout.stack}>
        <Text style={type.screen} accessibilityRole="header">Thư viện</Text>
        <Collection title="Hệ thống bài tập" route="/exercises" total={exercises.data?.total}
          image={exercises.data?.items.find(item => item.imageUrl)?.imageUrl} failed={exercises.isError} />
        <Collection title="Công thức nấu ăn" route="/recipes" total={recipes.data?.total}
          image={recipes.data?.items.find(item => item.details?.thumbnail)?.details?.thumbnail} failed={recipes.isError} />
        {waiting && slow && (
          <Text style={type.small} accessibilityLiveRegion="polite">
            Đang chờ staging phản hồi. Lần mở đầu có thể mất hơn 30 giây.
          </Text>
        )}
      </View>
      <View style={layout.stack}>
        <Text style={type.screen} accessibilityRole="header">Công cụ</Text>
        <Action label="Tạo lịch tập PDF" onPress={() => router.navigate("/workout-planner")}
          icon={<CalendarDays color={color.primary} size={size.icon} />} />
        <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")}
          icon={<Calculator color={color.primary} size={size.icon} />} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  staging: {
    ...type.caption, paddingVertical: space.xs, paddingHorizontal: space.md,
    color: color.primary, backgroundColor: color.subtle, borderRadius: radius.md,
  },
  collection: {
    ...layout.card, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md,
  },
  preview: {
    width: "30%", maxWidth: 136, aspectRatio: 1, backgroundColor: color.subtle, borderRadius: radius.md,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
  },
  exercise: { backgroundColor: color.surface },
  description: { flex: 1, gap: space.xs },
  pressed: { borderColor: color.primary, backgroundColor: color.subtle },
});
