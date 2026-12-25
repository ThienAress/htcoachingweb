import WifiOff from "lucide-react-native/icons/wifi-off";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { dark, font, type, useTheme } from "../theme";
import { hour } from "../ui/dates";
import { Skeleton } from "../ui/controls";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

export function OfflineMeals({ updatedAt }: { updatedAt: number }) {
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <WifiOff size={22} color={dark.warning} />
      <Text style={[type.body, { flex: 1, color: dark.white }]}>
        <Text style={{ fontFamily: font.bold }}>Đang mất mạng.</Text>
        {updatedAt > 0 ? " Dữ liệu lúc " + hour.format(new Date(updatedAt)) + "." : ""}
        {" Bữa mới sẽ tự gửi khi có mạng."}
      </Text>
    </View>
  );
}

export function MealLoading() {
  const c = useTheme();
  const { height, width, fontScale } = useWindowDimensions();
  const stacked = width < 380 || fontScale > 1.1;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Đang tải bữa ăn"
      accessibilityState={{ busy: true }} style={{ gap: 24, minHeight: height - 188 }}>
      <Sheet style={[styles.summary, !stacked && styles.row]}>
        <View style={[styles.circle, { borderColor: c.skeleton }]} />
        <View style={[{ gap: 16 }, !stacked && { flex: 1 }]}>
          <Skeleton height={18} width="70%" />
          <Skeleton height={10} />
          <Skeleton height={10} />
          <Skeleton height={10} />
        </View>
      </Sheet>
      {[0, 1].map(index => (
        <View style={[styles.row, { gap: 12 }]} key={index}>
          <Skeleton height={104} width={104} radius={18} />
          <View style={{ flex: 1, gap: 12 }}>
            <Skeleton height={18} width="50%" />
            <Skeleton height={14} width="90%" />
            <Skeleton height={14} width="30%" />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14 },
  row: { flexDirection: "row", alignItems: "center" },
  circle: { width: 128, height: 128, borderRadius: 64, borderWidth: 13, alignSelf: "center" },
  summary: { marginHorizontal: -4, padding: 20, gap: 20, borderRadius: 24 },
});
