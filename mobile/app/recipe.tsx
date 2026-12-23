import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { StyleSheet, View } from "react-native";
import { useMealLaunch } from "../src/meals/MealLaunch";
import { RecipeActions, RecipeBookmark, RecipeSource } from "../src/nutrition/RecipeActions";
import { RecipeImage, recipeLabel, RecipeNutrition } from "../src/nutrition/RecipeInfo";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { useCatalog } from "../src/ui/CatalogAccess";
import { CatalogReviews } from "../src/ui/CatalogReviews";
import { Action, Page } from "../src/ui/controls";
import { NutrientGrid } from "../src/ui/Nutrition";
import { layout } from "../src/ui/QueryContent";
import { Header, IconButton, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";

export default function Recipe() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { nutrition, cacheKey, mode } = useCatalog();
  const launch = useMealLaunch();
  const c = useTheme();
  const query = useQuery({
    ...sessionRead, queryKey: ["recipe", cacheKey, slug], queryFn: () => nutrition.recipe(slug),
  });
  const item = readable(query);
  const status = <ReadStatus query={query} loading="Đang tải công thức…" />;
  if (!item) return (
    <Page tab edge>
      <Header title="Công thức" />
      <View style={{ padding: 20 }}>{status}</View>
    </Page>
  );
  const details = [item.category, item.area].filter(Boolean).map(recipeLabel).join(", ");
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <View style={styles.cover}>
        <RecipeImage uri={item.thumbnail} title={"Ảnh " + item.name} cover />
        <IconButton label="Quay lại" onPress={() => router.canGoBack() ? router.back() : router.replace("/")}>
          <ArrowLeft size={24} color={c.text} />
        </IconButton>
        {mode !== "public" && item.saved !== undefined && <RecipeBookmark key={item.id} item={item} slug={slug} />}
      </View>
      <Sheet one style={{ gap: 22 }}>
        {query.error && status}
        <View>
          <Text accessibilityRole="header" style={[type.title, styles.name]}>{item.name}</Text>
          {!!item.prepTime && <Text style={[type.body, { color: c.secondary }]}>{item.prepTime}</Text>}
        </View>
        {item.nutrition ? (
          <View style={{ gap: 8 }}>
            <NutrientGrid value={item.nutrition} />
            <Text style={type.small}>Tính cho cả món.</Text>
          </View>
        ) :
          <Text style={type.small}>Chưa có thông tin dinh dưỡng cho công thức này.</Text>}
        <View>
          <Text style={[type.title, { marginBottom: 4 }]} accessibilityRole="header">Nguyên liệu</Text>
          {!item.ingredients.length && <Text style={type.small}>Chưa có danh sách nguyên liệu.</Text>}
          {item.ingredients.map(({ name, measure }, index) => (
            <View key={index} accessible accessibilityLabel={[name, measure].filter(Boolean).join(": ")}
              style={[styles.ingredient, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
              <Text style={[type.body, { fontSize: 16, flexShrink: 1 }]}>{name}</Text>
              {!!measure && <Text style={[type.label, { maxWidth: "50%", textAlign: "right" }]}>{measure}</Text>}
            </View>
          ))}
        </View>
        <View style={{ gap: 8 }}>
          <Text style={type.title} accessibilityRole="header">Cách nấu</Text>
          {!item.instructions.length && <Text style={type.small}>Chưa có hướng dẫn từng bước.</Text>}
          {item.instructions.map((step, index) => (
            <Text key={index} style={[type.body, styles.step]}>{index + 1}. {step}</Text>
          ))}
        </View>
        {mode === "customer" && launch && (
          <Action big tone="primary" label="Ghi vào bữa ăn"
            onPress={() => launch.start({ kind: "text", draft: { recipe: { id: item.id, label: item.name } } })} />
        )}
        <View style={layout.stack}>
          {!!details && <Text style={type.body}>{details}</Text>}
          {!!item.tags.length && <Text style={type.small}>{item.tags.map(recipeLabel).join(", ")}</Text>}
          {item.nutrition && <RecipeNutrition value={item.nutrition} />}
          {mode !== "public" && <RecipeActions key={item.id} item={item} />}
          {item.sourceUrl && <RecipeSource key={item.sourceUrl} url={item.sourceUrl} />}
          {mode !== "public" && <CatalogReviews key={"reviews-" + item.id} target="recipes" id={item.id} />}
          {mode !== "coach" && <Action label="Tính nhu cầu năng lượng (TDEE)" onPress={() => router.navigate("/tdee")} />}
          <Action label="Hệ thống bài tập" onPress={() => router.navigate("/exercises")} />
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  cover: { minHeight: 320, paddingTop: 20, paddingHorizontal: 12, paddingBottom: 42, flexDirection: "row", gap: 12 },
  name: { fontSize: 30, lineHeight: 40 },
  ingredient: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 44 },
  step: { fontSize: 16, lineHeight: 25 },
});
