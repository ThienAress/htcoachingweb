import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { RecipeActions, RecipeSource } from "../src/nutrition/RecipeActions";
import { RecipeInfo, RecipeNutrition } from "../src/nutrition/RecipeInfo";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { CatalogReviews } from "../src/ui/CatalogReviews";
import { Action, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";

export default function Recipe() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { nutrition, cacheKey, mode } = useCatalog();
  const query = useQuery({
    ...sessionRead, queryKey: ["recipe", cacheKey, slug], queryFn: () => nutrition.recipe(slug),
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
          {!!item.tags.length && <Text style={type.small}>{item.tags.join(" · ")}</Text>}
          {mode !== "public" && <RecipeActions key={item.id} item={item} slug={slug} />}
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
          {item.sourceUrl && <RecipeSource key={item.sourceUrl} url={item.sourceUrl} />}
          {mode !== "public" && <CatalogReviews key={"reviews-" + item.id} target="recipes" id={item.id} />}
          {mode !== "coach" && <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />}
          <Action label="Hệ thống bài tập" onPress={() => router.navigate("/exercises")} />
        </>
      )}
    </Page>
  );
}
