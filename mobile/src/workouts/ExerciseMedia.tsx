import Dumbbell from "lucide-react-native/icons/dumbbell";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../theme";
import { CatalogImage } from "../ui/Catalog";

export function ExerciseThumbnail({ uri, size }: { uri?: string | null; size: number }) {
  const c = useTheme();
  return (
    <View style={[styles.photo, { width: size, height: size, backgroundColor: c.surface, borderColor: c.border }]}>
      <CatalogImage uri={uri} contentFit="contain" style={StyleSheet.absoluteFill}
        fallback={<Dumbbell size={28} color={c.secondary} />} />
    </View>
  );
}

export function Difficulty({ value }: { value: number }) {
  const c = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={"Độ phức tạp " + value + " trên 5"}
      style={{ flexDirection: "row", gap: 3 }}>
      {[1, 2, 3, 4, 5].map(level => (
        <View key={level} style={[styles.bar, { backgroundColor: value >= level ? c.primary : c.silver }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderRadius: 14 },
  bar: { width: 6, height: 14, borderRadius: 2 },
});
