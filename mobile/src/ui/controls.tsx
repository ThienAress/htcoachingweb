import { StatusBar } from "expo-status-bar";
import { useContext, useState, type ReactNode, type Ref, type ComponentRef } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { font, radius, size, space, type, useTheme } from "../theme";
import { PageBottom, ScreenFocus, useContentBottom } from "./insets";
import { Text } from "./Text";

type ActionProps = {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: "primary" | "secondary" | "danger" | "ink" | "tint" | "link" | "white" | "dark";
  icon?: ReactNode;
  small?: boolean;
  big?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Action({
  label, accessibilityLabel, onPress, disabled, busy, icon, tone = "secondary", small, big, style,
}: ActionProps) {
  const [focused, setFocused] = useState(false);
  const c = useTheme();
  const blocked = !!(busy || disabled);
  const [backgroundColor, foreground] = {
    primary: [c.primary, c.onPrimary], secondary: [c.muted, c.text], danger: [c.dangerBg, c.danger],
    ink: [c.picked, c.onPicked], tint: [c.tint, c.onTint], link: ["transparent", c.primary], white: [c.white, c.ink],
    dark: [c.stair, c.white],
  }[tone];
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
        styles.button, { backgroundColor }, small && styles.small, big && styles.big,
        tone === "link" && { paddingHorizontal: 0 }, style,
        pressed && { opacity: 0.8 },
        focused && { outlineWidth: 2, outlineColor: c.primary, outlineOffset: 2 },
        blocked && tone !== "link" && { backgroundColor: c.muted },
      ]}
    >
      {busy ? <ActivityIndicator color={c.secondary} /> : icon}
      <Text style={[type.label, styles.buttonLabel, small && { fontSize: 14 },
        { color: blocked ? c.secondary : foreground }]}>{label}</Text>
    </Pressable>
  );
}

type PageProps = {
  children: ReactNode;
  tab?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  keyboardAvoided?: boolean;
  edge?: boolean;
  hero?: ReactNode;
  heroColor?: string;
  onScroll?: ScrollViewProps["onScroll"];
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  contentStyle?: StyleProp<ViewStyle>;
};

export function Page({
  children, tab = false, refreshing = false, onRefresh, keyboardAvoided = false,
  edge, hero, heroColor, scrollRef, onScroll, contentStyle,
}: PageProps) {
  const c = useTheme();
  const bottom = useContentBottom();
  const focused = useContext(ScreenFocus);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: hero ? heroColor ?? c.ink : c.bg }}
      edges={tab ? ["left", "right", "top"] : undefined}>
      {!!hero && focused && <StatusBar style="light" />}
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={onScroll ? 64 : undefined}
        style={{ backgroundColor: c.bg }} contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={!keyboardAvoided}
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />
        ) : undefined}>
        {hero && (
          <View style={[styles.hero, { backgroundColor: heroColor ?? c.ink }]}><View style={styles.heroContent}>{hero}</View></View>
        )}
        <View style={[styles.content, !edge && styles.pad, tab && { paddingBottom: bottom }, contentStyle]}>
          <PageBottom value={tab ? bottom : 0}>{children}</PageBottom>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Notice({ children, success = false }: { children: string; success?: boolean }) {
  const c = useTheme();
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[type.small, styles.notice,
      { color: success ? c.success : c.danger, backgroundColor: success ? c.successBg : c.dangerBg }]}>
      {children}
    </Text>
  );
}

export function Skeleton({ height, width = "100%", radius = 14 }: {
  height: number; width?: ViewStyle["width"]; radius?: number;
}) {
  const c = useTheme();
  return <View style={{ height, width, borderRadius: radius, backgroundColor: c.skeleton }} />;
}

export function Loading({ label }: { label: string }) {
  const c = useTheme();
  return (
    <View accessibilityState={{ busy: true }} style={[styles.loading, { backgroundColor: c.surface }]}>
      <Skeleton height={20} width="62%" />
      <Skeleton height={14} />
      <Skeleton height={14} width="82%" />
      <Text style={type.small} accessibilityLiveRegion="polite">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: "center" },
  content: { flexGrow: 1, maxWidth: size.content, width: "100%" },
  hero: { width: "100%", alignItems: "center" },
  heroContent: { width: "100%", maxWidth: size.content },
  pad: { padding: space.xl, gap: space.xl },
  button: {
    minHeight: size.button, minWidth: size.touch, maxWidth: "100%",
    justifyContent: "center", alignItems: "center", flexDirection: "row",
    gap: space.sm, paddingVertical: 10, paddingHorizontal: space.xl, borderRadius: 14,
  },
  small: { minHeight: size.touch, paddingHorizontal: space.lg, borderRadius: radius.md },
  big: { minHeight: 56, borderRadius: 18, width: "100%" },
  buttonLabel: { fontFamily: font.bold, flexShrink: 1, textAlign: "center" },
  notice: { padding: space.lg, borderRadius: radius.md },
  loading: { gap: space.md, padding: space.xl, borderRadius: 20 },
});
