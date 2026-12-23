import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { radius, size, space, type, useTheme } from "../theme";
import { Page } from "./controls";
import { Text } from "./Text";

type Props = { title: string; icon: LucideIcon; children: string };

export function Feature({ title, icon: Icon, children }: Props) {
  const c = useTheme();
  return (
    <Page tab>
      <Text accessibilityRole="header" style={type.screen}>{title}</Text>
      <View style={styles.empty}>
        <View style={[styles.icon, { backgroundColor: c.tint }]}>
          <Icon size={36} color={c.primary} strokeWidth={1.8} />
        </View>
        <Text style={[type.body, styles.text]}>{children}</Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  empty: {
    flex: 1, alignItems: "center", justifyContent: "center", gap: space.lg,
    paddingBottom: size.tabBar, minHeight: 220,
  },
  icon: {
    alignItems: "center", justifyContent: "center",
    width: size.thumb, height: size.thumb, borderRadius: radius.xl,
  },
  text: { maxWidth: 330, textAlign: "center" },
});
