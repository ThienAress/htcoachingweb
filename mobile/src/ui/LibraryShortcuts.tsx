import { router } from "expo-router";
import ChefHat from "lucide-react-native/icons/chef-hat";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import MailCheck from "lucide-react-native/icons/mail-check";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Text } from "./Text";

const libraries = [
  { title: "Bài tập", label: "Hệ thống bài tập", route: "/exercises", Icon: Dumbbell, hint: "Tra kỹ thuật, tạo lịch" },
  { title: "Công thức", label: "Công thức nấu ăn", route: "/recipes", Icon: ChefHat, hint: "Món ăn và dinh dưỡng" },
] as const;
const practiceCenter = {
  title: "Thực hành", label: "Trung tâm thực hành", route: "/practice-center", Icon: MailCheck, hint: "Gửi thử email cho bạn",
} as const;

export function LibraryShortcuts({ practice = false }: { practice?: boolean }) {
  const c = useTheme();
  return (
    <View style={styles.row}>
      {[...libraries, ...(practice ? [practiceCenter] : [])].map(({ title, label, route, Icon, hint }) => (
        <Pressable key={route} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
          onPress={() => router.navigate(route)}
          style={({ pressed }) => [styles.tile, { backgroundColor: c.surface }, pressed && { opacity: 0.7 }]}>
          <Icon size={26} color={c.primary} />
          <View>
            <Text style={type.label}>{title}</Text>
            <Text style={type.small}>{hint}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  tile: { flexBasis: 130, flexGrow: 1, gap: 8, padding: 16, borderRadius: 20 },
});
