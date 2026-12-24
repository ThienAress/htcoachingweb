import { Pressable, StyleSheet, View } from "react-native";
import { privacyProblem, privacyUrl, useOutsideLink } from "../links";
import { font, size, useTheme } from "../theme";
import { Notice } from "./controls";
import { Text } from "./Text";

/** Dòng mở trang Quyền riêng tư trên web. */
export function PrivacyLink({ label = "Quyền riêng tư", onDark }: { label?: string; onDark?: boolean }) {
  const c = useTheme();
  const { problem, open } = useOutsideLink();
  return (
    <View style={styles.box}>
      <Pressable accessibilityRole="link" accessibilityLabel={label} accessibilityHint="Mở bằng trình duyệt"
        onPress={() => open(privacyUrl(), privacyProblem)}
        style={({ pressed }) => [styles.link, onDark && styles.center, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.label, onDark ? [styles.dark, { color: c.white }] : { color: c.primary }]}>{label}</Text>
      </Pressable>
      {!!problem && <Notice>{problem}</Notice>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  link: { minHeight: size.touch, justifyContent: "center", alignSelf: "flex-start" },
  center: { alignSelf: "center", paddingHorizontal: 16 },
  label: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  dark: { fontSize: 14, lineHeight: 20, textDecorationLine: "underline" },
});
