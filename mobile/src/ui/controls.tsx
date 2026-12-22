import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, radius, size, space, type } from "../theme";

type ActionProps = {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: "primary" | "secondary" | "danger";
  icon?: ReactNode;
};

export function Action({
  label, accessibilityLabel, onPress, disabled, busy, icon, tone = "secondary",
}: ActionProps) {
  const [focused, setFocused] = useState(false);
  const blocked = !!(busy || disabled);
  const foreground = tone === "primary" ? color.surface : tone === "danger" ? color.danger : color.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ busy: !!busy, disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        tone === "primary" && styles.primary,
        pressed && { backgroundColor: tone === "primary" ? color.pressed : color.muted },
        focused && styles.focus,
        blocked && styles.disabled,
      ]}
    >
      {busy ? <ActivityIndicator color={foreground} /> : icon}
      <Text style={[type.label, styles.buttonLabel, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

type PageProps = {
  children: ReactNode;
  tab?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  keyboardAvoided?: boolean;
};

export function Page({ children, tab = false, refreshing = false, onRefresh, keyboardAvoided = false }: PageProps) {
  return (
    <SafeAreaView style={styles.page} edges={tab ? ["left", "right", "top"] : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={!keyboardAvoided}
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.primary} />
        ) : undefined}>
        <View style={styles.content}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Notice({ children, success = false }: { children: string; success?: boolean }) {
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[type.small, styles.notice, success && styles.success]}
    >
      {children}
    </Text>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <View accessibilityState={{ busy: true }} style={styles.loading}>
      <ActivityIndicator color={color.primary} />
      <Text style={type.small} accessibilityLiveRegion="polite">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  scroll: { flexGrow: 1, alignItems: "center" },
  content: {
    flexGrow: 1, maxWidth: 620, width: "100%", padding: space.xl, gap: space.xl,
  },
  button: {
    minHeight: size.button, minWidth: size.touch, maxWidth: "100%",
    justifyContent: "center", alignItems: "center", flexDirection: "row",
    gap: space.sm, paddingVertical: space.md, paddingHorizontal: space.lg, borderWidth: 1,
    borderColor: color.strongBorder, borderRadius: radius.md, backgroundColor: color.surface,
  },
  primary: { backgroundColor: color.primary, borderColor: color.primary },
  disabled: { opacity: 0.6 },
  focus: { outlineWidth: 2, outlineColor: color.primary, outlineOffset: 2 },
  buttonLabel: { flexShrink: 1, textAlign: "center" },
  notice: {
    color: color.danger, backgroundColor: color.dangerBg, padding: space.lg, borderRadius: radius.md,
  },
  success: { backgroundColor: color.successBg, color: color.success },
  loading: { alignItems: "center", justifyContent: "center", flexGrow: 1, gap: space.md, padding: space.xl },
});
