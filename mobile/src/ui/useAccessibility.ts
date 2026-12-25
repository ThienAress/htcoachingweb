import { useEffect, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform } from "react-native";

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    const change = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    void AccessibilityInfo.isReduceMotionEnabled?.()?.then(value => {
      if (active) setReduced(value);
    });
    return () => { active = false; change?.remove(); };
  }, []);
  return reduced;
}

export function useOpaqueMenu() {
  const [opaque, setOpaque] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let active = true;
    const change = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setOpaque);
    void AccessibilityInfo.isReduceTransparencyEnabled?.()?.then(value => {
      if (active) setOpaque(value);
    });
    return () => { active = false; change?.remove(); };
  }, []);
  return opaque;
}

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible?.() ?? false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return visible;
}
