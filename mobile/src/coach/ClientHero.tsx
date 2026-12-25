import ArrowLeft from "lucide-react-native/icons/arrow-left";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useAndroidBack } from "../ui/useAndroidBack";

/** Đầu trang nền đen của một khách. Không có `name` khi HLV đã mất quyền xem khách này. */
export function ClientHero({ name, fallback, hint, backLabel, onBack, children }: {
  name?: string; fallback: string; hint?: string; backLabel: string; onBack: () => void; children?: ReactNode;
}) {
  const c = useTheme();
  useAndroidBack(onBack);
  return (
    <View style={styles.hero}>
      <View style={styles.top}>
        <IconButton label={backLabel} ink style={{ backgroundColor: "transparent" }} onPress={onBack}>
          <ArrowLeft size={24} color={c.white} />
        </IconButton>
        {name ? <Avatar name={name} onInk /> : null}
        <View style={styles.text}>
          <Text style={[styles.name, { color: c.white }]} accessibilityRole="header">{name ?? fallback}</Text>
          {!!name && !!hint && <Text style={[type.body, { color: c.silver }]}>{hint}</Text>}
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 16, paddingBottom: 18, gap: 12 },
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 6, paddingRight: 20 },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.display, fontSize: 22, lineHeight: 30 },
});
