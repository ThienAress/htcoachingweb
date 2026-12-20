import { router } from "expo-router";
import ChefHat from "lucide-react-native/icons/chef-hat";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { color, radius, size, space, type } from "../theme";

const libraries = [
  { title: "Hệ thống bài tập", route: "/exercises", Icon: Dumbbell, hint: "Tra cứu kỹ thuật và tạo lịch tập PDF" },
  { title: "Công thức nấu ăn", route: "/recipes", Icon: ChefHat, hint: "Tìm món, xem dinh dưỡng và lưu công thức" },
] as const;

export function LibraryShortcuts() {
  return (
    <View style={styles.row}>
      {libraries.map(({ title, route, Icon, hint }) => (
        <Pressable key={route} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint}
          onPress={() => router.navigate(route)}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <View style={styles.icons}>
            <Icon size={size.icon} color={color.primary} />
            <ChevronRight size={20} color={color.secondary} />
          </View>
          <Text style={type.label}>{title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.md, flexWrap: "wrap" },
  link: {
    flexBasis: 136, flexGrow: 1, minHeight: size.touch, padding: space.md, gap: space.sm,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface,
  },
  icons: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pressed: { backgroundColor: color.subtle, borderColor: color.primary },
});
