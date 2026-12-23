import type { CatalogRecipeItem, RecipeDetail } from "@htcoaching/contracts";
import { router } from "expo-router";
import ChefHat from "lucide-react-native/icons/chef-hat";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { type, useTheme } from "../theme";
import { CatalogImage } from "../ui/Catalog";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";

const translations: Record<string, string> = {
  Beef: "Thịt bò", Chicken: "Thịt gà", Dessert: "Tráng miệng", Lamb: "Thịt cừu", Miscellaneous: "Món khác",
  Pasta: "Mì Ý", Pork: "Thịt heo", Seafood: "Hải sản", Side: "Món ăn kèm", Starter: "Khai vị",
  Vegan: "Thuần chay", Vegetarian: "Món chay", Breakfast: "Bữa sáng", Goat: "Thịt dê",
  Vietnamese: "Việt Nam", British: "Anh", American: "Mỹ", Chinese: "Trung Quốc", French: "Pháp", Japanese: "Nhật Bản",
  Thai: "Thái Lan", Indian: "Ấn Độ", Italian: "Ý", Mexican: "Mexico", Spanish: "Tây Ban Nha", Korean: "Hàn Quốc",
  Canadian: "Canada", Malaysian: "Malaysia", Greek: "Hy Lạp", Turkish: "Thổ Nhĩ Kỳ", Moroccan: "Ma-rốc",
  Polish: "Ba Lan", Dutch: "Hà Lan", Egyptian: "Ai Cập", Russian: "Nga", Unknown: "Chưa phân loại",
  Filipino: "Philippines", Ukrainian: "Ukraina", Irish: "Ai-len", Jamaican: "Jamaica", Kenyan: "Kenya",
  Portuguese: "Bồ Đào Nha", "Saudi Arabian": "Ả Rập Xê Út", Croatian: "Croatia", Tunisian: "Tunisia",
  Norwegian: "Na Uy", Australian: "Úc", Argentine: "Argentina", Algerian: "Algeria", Venezuelan: "Venezuela",
  Uruguayan: "Uruguay", Syrian: "Syria", Slovakian: "Slovakia",
};
export const recipeLabel = (text: string) => Object.hasOwn(translations, text) ? translations[text] ?? text : text;

export function RecipeImage({ uri, title, cover = false }: { uri?: string | null; title: string; cover?: boolean }) {
  const c = useTheme();
  const style = cover ? StyleSheet.absoluteFill : styles.thumb;
  return (
    <CatalogImage uri={uri} style={style} contentFit="cover" accessibilityLabel={title} fallback={
      <View style={[style, styles.fallback, { backgroundColor: c.muted }]}>
        <ChefHat size={36} color={c.secondary} />
      </View>
    } />
  );
}

export function RecipeCard({ item, featured }: { item: CatalogRecipeItem; featured?: boolean }) {
  const c = useTheme();
  const { details, name } = item;
  const slug = details?.slug;
  const info = details ? [details.prepTime, recipeLabel(details.category), recipeLabel(details.area)]
    .filter(Boolean).join(", ") : "Chưa có chi tiết.";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={"Xem công thức " + name} accessibilityHint={info}
      accessibilityState={{ disabled: !slug }} disabled={!slug}
      style={({ pressed }) => [featured ? styles.cover : { gap: 8 }, pressed && { opacity: 0.8 }]}
      onPress={() => slug && router.push({ pathname: "/recipe", params: { slug } })}>
      <RecipeImage uri={details?.thumbnail} title="Ảnh món ăn" cover={featured} />
      <View>
        {featured && (
          <View pointerEvents="none" style={styles.shade}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="recipeShade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={c.ink} stopOpacity={0} />
                  <Stop offset="0.5" stopColor={c.ink} stopOpacity={0.66} />
                  <Stop offset="1" stopColor={c.ink} stopOpacity={0.92} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#recipeShade)" />
            </Svg>
          </View>
        )}
        <Text style={featured ? [type.title, styles.headline, { color: c.white }] : type.label}>{name}</Text>
        {!!info && <Text style={featured ? [type.body, { color: c.white }] : [type.small, { letterSpacing: -0.25 }]}>{info}</Text>}
      </View>
    </Pressable>
  );
}

export function RecipeNutrition({ value }: { value: NonNullable<RecipeDetail["nutrition"]> }) {
  const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 });
  return (
    <View style={layout.stack}>
      <Text style={type.heading} accessibilityRole="header">Dinh dưỡng cả món</Text>
      <Text style={type.body}>Đường {format.format(value.sugars)} g, muối {format.format(value.salt)} g</Text>
      {value.additional.map(({ label, unit, value: amount }, index) => (
        <Text key={index} style={type.small}>{label}: {format.format(amount)} {unit === "mcg" ? "µg" : unit}</Text>
      ))}
      <Text style={type.small}>Số liệu cho toàn bộ công thức. Giá trị thực tế có thể thay đổi theo nguyên liệu và cách chế biến.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { minHeight: 230, borderRadius: 24, overflow: "hidden", justifyContent: "flex-end", padding: 18, paddingBottom: 16 },
  shade: { position: "absolute", left: -18, right: -18, top: -74, bottom: -16 },
  thumb: { width: "100%", height: 150, borderRadius: 20 },
  fallback: { alignItems: "center", justifyContent: "center" },
  headline: { fontSize: 26, lineHeight: 36 },
});
