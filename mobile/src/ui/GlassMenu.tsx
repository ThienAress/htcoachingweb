import { BlurView } from "expo-blur";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import {
  Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions,
} from "react-native";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { useMember } from "../auth/member";
import { size, useTheme } from "../theme";
import { menuBottom } from "./insets";
import { QuickSheet } from "./QuickSheet";
import { isTab, parentTab, TabIcon, tabLabels, type TabName } from "./TabIcons";
import { useKeyboardVisible, useOpaqueMenu, useReducedMotion } from "./useAccessibility";

const native = Platform.OS !== "web";
// Nút Ghi rộng 70, chừa 6 mỗi bên.
const recordSlot = 82;

function useTransition(active: boolean, reduced: boolean, duration: number, delay = 0) {
  const [value] = useState(() => new Animated.Value(active ? 1 : 0));
  useEffect(() => {
    if (reduced) {
      value.setValue(active ? 1 : 0);
      return;
    }
    const change = Animated.timing(value, {
      toValue: active ? 1 : 0, duration: !active && delay ? 120 : duration, delay: active ? delay : 0,
      easing: Easing.bezier(0.2, 1.2, 0.3, 1), useNativeDriver: native,
    });
    change.start();
    return () => change.stop();
  }, [value, active, reduced, duration, delay]);
  return value;
}

function RecordButton({ open, toggle, reduced }: { open: boolean; toggle: () => void; reduced: boolean }) {
  const c = useTheme();
  const rotation = useTransition(open, reduced, 420);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={open ? "Đóng Ghi nhanh" : "Ghi"}
      accessibilityState={{ expanded: open }} onPress={toggle}
      style={({ pressed }) => [styles.record, { backgroundColor: c.brand, borderColor: c.surface },
        pressed && !reduced && { transform: [{ scale: 0.93 }] }]}>
      <Animated.View style={reduced ? undefined : {
        transform: [{ rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "135deg"] }) }],
      }}>
        <Svg width={40} height={40} viewBox="0 0 24 24" stroke={c.ink} strokeWidth={2.5} strokeLinecap="round">
          <Path d={open && reduced ? "M7 7l10 10M7 17 17 7" : "M5 12h14M12 5v14"} />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

function MenuItem({ name, selected, user, photo, dot, onPress, onLongPress, reduced }: {
  name: TabName; selected: boolean; user: string; photo: string; dot: boolean; onPress: () => void; onLongPress: () => void; reduced: boolean;
}) {
  const c = useTheme();
  const focus = useTransition(selected, reduced, 380, 130);
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={tabLabels[name]} accessibilityState={{ selected }}
      accessibilityValue={dot ? { text: "có báo cáo chưa xem" } : undefined}
      onPress={onPress} onLongPress={onLongPress} style={styles.item}>
      <Animated.View pointerEvents="none" style={[styles.selection, { backgroundColor: c.selected },
        reduced ? { opacity: selected ? 1 : 0 } : {
          opacity: focus.interpolate({ inputRange: [0, 0.8], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [{ scale: focus.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
        }]} />
      <TabIcon name={name} selected={selected} user={user} photo={photo} />
      {dot && !selected && <View pointerEvents="none" style={[styles.dot, { backgroundColor: c.badge, borderColor: c.menuSurface }]} />}
    </Pressable>
  );
}

function Bloom({ pulse, center }: { pulse: Animated.Value; center: number }) {
  const c = useTheme();
  return (
    <Animated.View pointerEvents="none" style={[styles.light, {
      left: center - 95, opacity: pulse.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 0] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.4, 0.9, 1.25] }) }],
    }]}>
      <Svg width={190} height={190}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={0} stopColor={c.bloom} />
            <Stop offset={0.32} stopColor={c.bloom} stopOpacity={0.75} />
            <Stop offset={0.7} stopColor={c.bloom} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={95} cy={95} r={95} fill="url(#glow)" />
      </Svg>
    </Animated.View>
  );
}

export type BlurTargets = Record<string, RefObject<ComponentRef<typeof View> | null>>;

export function GlassMenu({ state, emitter, navigateToTab, insets, targets, onCover, unread }: BottomTabBarProps & {
  targets: BlurTargets; onCover?: (covered: boolean) => void; unread?: Partial<Record<TabName, boolean>>;
}) {
  const { profile, mode, mealScanEnabled } = useMember();
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardVisible();
  const reduced = useReducedMotion();
  const opaque = useOpaqueMenu();
  const [menuOn, setMenuOn] = useState<string>();
  const [pulse] = useState(() => new Animated.Value(1));
  const route = state.routes[state.index]!;
  const customer = mode === "customer";
  const active = parentTab(route.name, customer);
  const previous = useRef(active);
  const open = customer && menuOn === route.key && !keyboard;
  useEffect(() => {
    if (previous.current === active || !active || !previous.current || reduced) {
      previous.current = active;
      pulse.setValue(1);
      return;
    }
    previous.current = active;
    pulse.setValue(0);
    const motion = Animated.timing(pulse, {
      toValue: 1, duration: 460, easing: Easing.out(Easing.quad), useNativeDriver: native,
    });
    motion.start();
    return () => motion.stop();
  }, [active, pulse, reduced]);
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => { setMenuOn(undefined); return true; });
    onCover?.(true);
    return () => { back.remove(); onCover?.(false); };
  }, [open, onCover]);
  if (menuOn && !open) setMenuOn(undefined);
  if (!active || keyboard) return null;

  const tabs = state.routes.filter(item => isTab(item.name));
  const bottom = menuBottom(insets.bottom);
  const barWidth = Math.min(size.content, width - insets.left - insets.right) - 32;
  const slot = (barWidth - 12 - (customer ? recordSlot : 0)) / tabs.length;
  const index = tabs.findIndex(item => item.name === active);
  const center = 6 + slot * (index + 0.5) + (customer && index >= 2 ? recordSlot : 0);
  const dateKey = (route.params as { dateKey?: string } | undefined)?.dateKey;
  const scale = (peak: number) => pulse.interpolate({ inputRange: [0, 0.32, 0.95, 1], outputRange: [1, peak, 1, 1] });
  return (
    <View style={[StyleSheet.absoluteFill, { left: insets.left, right: insets.right, alignItems: "center" }]}
      pointerEvents="box-none" accessibilityViewIsModal={open}>
      {open && <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng Ghi nhanh"
        style={[StyleSheet.absoluteFill, { backgroundColor: c.shade }]} onPress={() => setMenuOn(undefined)} />}
      <View pointerEvents="box-none" style={{ width: barWidth, flex: 1 }}>
        {open && <QuickSheet close={() => setMenuOn(undefined)} reduced={reduced} scan={mealScanEnabled}
          dateKey={route.name === "meals" ? dateKey : undefined} bottom={bottom + 80}
          maxHeight={height - bottom - 100 - insets.top} />}
        <Animated.View accessibilityRole="tablist" accessibilityLabel="Điều hướng chính"
          style={[styles.bar, { bottom, boxShadow: c.shadow },
            !reduced && { transform: [{ scaleX: scale(1.035) }, { scaleY: scale(1.05) }] }]}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glass]}>
            {!opaque && <BlurView key={route.key} style={StyleSheet.absoluteFill} intensity={80}
              tint="default" {...(Platform.OS === "android" ? {
                blurTarget: targets[route.name], blurMethod: "dimezisBlurViewSdk31Plus" as const,
              } : {})} />}
            <View style={[StyleSheet.absoluteFill, styles.edge, {
              borderColor: c.glassEdge, backgroundColor: opaque ? c.menuSurface : c.glass,
            }]} />
            {!reduced && <Bloom pulse={pulse} center={center} />}
          </View>
          {tabs.map(item => {
            if (!isTab(item.name)) return null;
            const record = customer && item.name === "training";
            return (
              // Đặt bề rộng cụ thể: trên điện thoại, flexGrow lồng nhau làm ô đầu chiếm hết thanh.
              <View key={item.key} style={[styles.slot, { width: slot + (record ? recordSlot : 0) }]}>
                {record && (
                  <RecordButton open={open} reduced={reduced} toggle={() => setMenuOn(open ? undefined : route.key)} />
                )}
                <MenuItem name={item.name} selected={active === item.name} user={profile.name} photo={profile.avatar} reduced={reduced}
                  dot={!!unread?.[item.name]}
                  onLongPress={() => emitter.emit({ type: "tabLongPress", target: item.key })}
                  onPress={() => {
                    setMenuOn(undefined);
                    const event = emitter.emit({ type: "tabPress", target: item.key, canPreventDefault: true });
                    if (item.key !== route.key && !event.defaultPrevented) navigateToTab(item.key);
                  }} />
              </View>
            );
          })}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, height: size.tabBar, padding: 6, flexDirection: "row",
    alignItems: "center", borderRadius: 32 },
  glass: { borderRadius: 32, overflow: "hidden" },
  edge: { borderRadius: 32, borderWidth: 1, borderTopWidth: 1.5 },
  light: { position: "absolute", top: -63 },
  slot: { flexDirection: "row", alignItems: "center" },
  item: { flex: 1, minWidth: size.touch, height: 52, alignItems: "center", justifyContent: "center" },
  selection: { position: "absolute", left: 3, right: 3, top: 0, bottom: 0, borderRadius: 26 },
  dot: { position: "absolute", left: "50%", top: "50%", width: 12, height: 12, borderRadius: 6, borderWidth: 1.5,
    marginLeft: 8, marginTop: 2 },
  record: { height: 70, width: 70, marginHorizontal: 6, borderWidth: 5, borderRadius: 35,
    alignItems: "center", justifyContent: "center" },
});
