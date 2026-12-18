import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { color, radius, size, space, type } from "../theme";
import { Page } from "./controls";

type Props = { title: string; icon: LucideIcon; children: string };

export function Feature({ title, icon: Icon, children }: Props) {
  return (
    <Page tab>
      <Text accessibilityRole="header" style={type.screen}>{title}</Text>
      <View style={styles.empty}>
        <View style={styles.icon}>
          <Icon size={36} color={color.primary} strokeWidth={1.8} />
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
    alignItems: "center", justifyContent: "center", backgroundColor: color.subtle,
    width: size.thumb, height: size.thumb, borderRadius: radius.xl,
  },
  text: { maxWidth: 330, textAlign: "center" },
});
