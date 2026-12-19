import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { RecipeInfo, RecipeNutrition } from "../src/nutrition/RecipeInfo";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";

export default function Recipe() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { profile, session } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: ["recipe", profile.id, slug], queryFn: () => session.nutrition.recipe(slug),
  });
  const item = readable(query);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <TrackingHeader title="Cách chế biến" />
      <ReadStatus query={query} loading="Đang tải công thức…" />
      {item && (
        <>
          <Text style={type.title}>{item.name}</Text>
          {!!item.nameEn && item.nameEn !== item.name && <Text style={type.small}>{item.nameEn}</Text>}
          <RecipeInfo data={item} />
          <RecipeNutrition value={item.nutrition} />
          <View style={layout.card}>
            <Text style={type.heading} accessibilityRole="header">Nguyên liệu</Text>
            {!item.ingredients.length && <Text style={type.small}>Chưa có danh sách nguyên liệu.</Text>}
            {item.ingredients.map(({ name, measure }, index) => (
              <Text key={index} style={type.body}>{[name, measure].filter(Boolean).join(" · ")}</Text>
            ))}
          </View>
          <View style={layout.stack}>
            <Text style={type.heading} accessibilityRole="header">Cách làm</Text>
            {!item.instructions.length && <Text style={type.small}>Chưa có hướng dẫn từng bước.</Text>}
            {item.instructions.map((step, index) => (
              <Text key={index} style={type.body}>{index + 1}. {step}</Text>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}
