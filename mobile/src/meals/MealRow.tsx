import Utensils from "lucide-react-native/icons/utensils";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useTheme } from "../theme";

export function MealRow({ photo, children, planned }: { photo?: ReactNode; children: ReactNode; planned?: boolean }) {
  const c = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const large = width / fontScale < 270;
  return (
    <View style={[styles.row, large && { flexDirection: "column", alignItems: "stretch" }]}>
      {photo || (
        <View style={[styles.photo, { backgroundColor: c.muted }, planned && {
          backgroundColor: c.bg, borderColor: c.strongBorder, borderWidth: 2, borderStyle: "dashed",
        }]}>
          <Utensils size={26} color={c.secondary} />
        </View>
      )}
      <View style={[{ justifyContent: "center", minWidth: 0 }, !large && { flex: 1 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12, flexDirection: "row", alignItems: "center", minHeight: 104 },
  photo: { width: 104, height: 104, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
