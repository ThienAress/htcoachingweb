import type { CatalogRecipeItem, RecipeDetail } from "@htcoaching/contracts";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import { Totals } from "../meals/MealList";
import { radius, type } from "../theme";
import { layout } from "../ui/QueryContent";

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

export function RecipeInfo({ data }: { data: NonNullable<CatalogRecipeItem["details"]> }) {
  const { category, area, prepTime, thumbnail } = data;
  const info = [recipeLabel(category), recipeLabel(area), prepTime].filter(Boolean);
  return (
    <>
      {thumbnail && <Image source={{ uri: thumbnail }} style={styles.cover} contentFit="cover"
        cachePolicy="memory-disk" accessibilityLabel="Ảnh món ăn" />}
      {!!info.length && <Text style={type.small}>{info.join(" · ")}</Text>}
    </>
  );
}

export function RecipeNutrition({ value }: { value: RecipeDetail["nutrition"] }) {
  const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 });
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Dinh dưỡng cả món</Text>
      {value ? (
        <>
          <Totals value={value} />
          <Text style={type.body}>Đường {format.format(value.sugars)} g · Muối {format.format(value.salt)} g</Text>
          {value.additional.map(({ label, unit, value: amount }) => (
            <Text key={label} style={type.small}>{label} · {format.format(amount)} {unit === "mcg" ? "µg" : unit}</Text>
          ))}
          <Text style={type.small}>Số liệu cho toàn bộ công thức. Giá trị thực tế có thể thay đổi theo nguyên liệu và cách chế biến.</Text>
        </>
      ) : <Text style={type.small}>Chưa có thông tin dinh dưỡng cho công thức này.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ cover: { width: "100%", aspectRatio: 1.8, borderRadius: radius.md } });
