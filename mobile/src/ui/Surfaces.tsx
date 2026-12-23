import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useContext, useEffect, useState, type ReactNode } from "react";
import {
  Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions,
  type StyleProp, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { size, type, useTheme } from "../theme";
import { PageBottom } from "./insets";
import { Text } from "./Text";
import { useReducedMotion } from "./useAccessibility";
import { useAndroidBack } from "./useAndroidBack";

type Container = { children: ReactNode; style?: StyleProp<ViewStyle> };

export function Sheet({ children, style, ink, one, flat }: Container & {
  ink?: boolean; one?: boolean; flat?: boolean;
}) {
  const c = useTheme();
  const bottom = useContext(PageBottom);
  return (
    <View style={[styles.sheet, { backgroundColor: ink ? c.panel : c.surface },
      one && styles.one, one && bottom > 0 && { marginBottom: -bottom, paddingBottom: bottom }, flat && { marginTop: 0 }, style]}>
      {children}
    </View>
  );
}

type Press = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
};

export function IconButton({ label, onPress, disabled, busy, selected, children, style, ink, soft }: Press & Container & {
  ink?: boolean; soft?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy, selected }}
      onPress={onPress} disabled={disabled || busy} style={({ pressed }) => [styles.icon,
        { backgroundColor: ink ? c.ink3 : soft ? c.muted : c.surface }, style,
        (pressed || disabled || busy) && { opacity: 0.6 }]}>
      {children}
    </Pressable>
  );
}

export function Header({ title, actions, back = true, backLabel = "Quay lại", ink, onBack, style, titleStyle }: {
  title: string; actions?: ReactNode; back?: boolean; backLabel?: string; ink?: boolean; onBack?: () => void;
  style?: StyleProp<ViewStyle>; titleStyle?: StyleProp<TextStyle>;
}) {
  const c = useTheme();
  const foreground = ink ? c.white : c.text;
  useAndroidBack(back ? onBack : undefined);
  return (
    <View style={[styles.header, back && styles.childHeader, style]}>
      {back && (
        <IconButton label={backLabel} ink={ink} style={{ backgroundColor: "transparent" }}
          onPress={onBack ?? (() => router.canGoBack() ? router.back() : router.replace("/"))}>
          <ArrowLeft size={24} color={foreground} />
        </IconButton>
      )}
      <Text accessibilityRole="header" style={[back ? type.heading : type.screen, { flex: 1, color: foreground }, titleStyle]}>
        {title}
      </Text>
      {actions}
    </View>
  );
}

type RowProps = {
  title: string; hint?: string; leading?: ReactNode; trailing?: ReactNode; children?: ReactNode;
  divider?: boolean; flat?: boolean; style?: StyleProp<ViewStyle>; label?: string;
  onPress?: () => void; disabled?: boolean; busy?: boolean; danger?: boolean;
};

export function ListRow({
  title, hint, leading, trailing, children, divider, flat, style, label, onPress, disabled, busy, danger,
}: RowProps) {
  const c = useTheme();
  const row = [styles.row, flat && { paddingHorizontal: 0 }, style];
  const content = (
    <>
      {divider && <View style={[styles.rule, { backgroundColor: c.border, left: flat ? 0 : 16, right: flat ? 0 : 16 }]} />}
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.label, { color: danger ? c.danger : c.text }]}>{title}</Text>
        {!!hint && <Text style={[type.small, { color: c.secondary }]}>{hint}</Text>}
        {children}
      </View>
      {trailing ?? (onPress && <ChevronRight size={20} color={c.secondary} />)}
    </>
  );
  if (!onPress) return <View style={row}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityHint={hint}
      disabled={disabled || busy} accessibilityState={{ disabled: !!disabled || !!busy, busy }}
      onPress={onPress} style={({ pressed }) => [row, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export function SlideIn({ children, style, reduced }: Container & { reduced: boolean }) {
  const [anim] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) {
      anim.setValue(1);
      return;
    }
    const motion = Animated.timing(anim, {
      toValue: 1, duration: 340, easing: Easing.bezier(0.2, 1.1, 0.3, 1), useNativeDriver: Platform.OS !== "web",
    });
    motion.start();
    return () => motion.stop();
  }, [anim, reduced]);
  return (
    <Animated.View style={[style, !reduced && { opacity: anim,
      transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function BottomSheet({ children, close, label, backdropColor }: Container & {
  close: () => void; label: string; backdropColor?: string;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  return (
    <Modal transparent onRequestClose={close} animationType="none">
      <SafeAreaView style={[styles.overlay, { backgroundColor: backdropColor ?? c.scrim }]} edges={["top", "left", "right"]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng" style={StyleSheet.absoluteFill} onPress={close} />
        <SlideIn reduced={reduced} style={[styles.panel, { backgroundColor: c.surface, maxHeight: height * 0.9 }]}>
          <SafeAreaView edges={["bottom"]}>
            <ScrollView accessibilityLabel={label} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.panelBody}>
              {children}
            </ScrollView>
          </SafeAreaView>
        </SlideIn>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { borderRadius: 20 },
  one: {
    flexGrow: 1, marginTop: -30, borderRadius: 0, borderTopLeftRadius: 30, borderTopRightRadius: 30,
    paddingHorizontal: 20, paddingTop: 24, paddingBottom: 30,
  },
  header: { flexDirection: "row", gap: 12, alignItems: "center", paddingHorizontal: 20, paddingTop: 28, paddingBottom: 12 },
  childHeader: { paddingTop: 20, paddingHorizontal: 12, paddingBottom: 8, gap: 4 },
  icon: { width: size.touch, height: size.touch, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 14, paddingHorizontal: 16 },
  rule: { position: "absolute", top: 0, height: 1 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  panel: { width: "100%", maxWidth: size.content, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: "hidden" },
  panelBody: { gap: 16, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 30 },
});
