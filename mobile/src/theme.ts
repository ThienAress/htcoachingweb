import { StyleSheet, useColorScheme } from "react-native";

export const light = {
  ink: "#111111", ink2: "#1e1f22", ink3: "#2b2d31", brand: "#ff5a00",
  // Thẻ và hình tròn nền đen nằm trên nền trang; mục đang chọn trong một nhóm.
  panel: "#111111", picked: "#111111", onPicked: "#ffffff",
  // Bậc tập trên nền đen: bậc chưa tới và bậc đã qua.
  stair: "#2b2d31", trail: "#5a2a10", onTrail: "#ffb48a",
  // Đạt tương phản 4,5 cho cả chữ cam nằm trên nền xám và nền cam nhạt.
  primary: "#c74200", pressed: "#a63700", tint: "#fff1e8", onTint: "#8f3000",
  skeleton: "#e3e6ea", bg: "#f3f4f6", surface: "#ffffff", muted: "#eceef1", border: "#e1e4e8", strongBorder: "#7c858e", unlit: "#c9ced3",
  text: "#17191c", secondary: "#565d64", carb: "#2b62c4", fat: "#e8ad00",
  success: "#047857", successBg: "#e3f4ec", warning: "#8a5a00", warningBg: "#fdf4e3",
  danger: "#b3261e", dangerBg: "#fdecea", badge: "#ff3b1f", onPrimary: "#ffffff", white: "#ffffff",
  // Chữ ghi chú trong ô chữ ký: ô luôn trắng nên chữ không đổi theo nền tối.
  onPaper: "#555c63",
  onInk: "#b3bac1", silver: "#c9ced3", steel: "#8b9198", rail: "rgba(255,255,255,0.28)",
  ghost: "rgba(255,255,255,0.38)", shade: "rgba(17,17,17,0.55)", scrim: "rgba(17,17,17,0.62)",
  glass: "rgba(255,255,255,0.64)", glassEdge: "rgba(255,255,255,0.7)", selected: "rgba(17,17,17,0.11)",
  menuIcon: "#111111", menuSurface: "#ffffff", bloom: "#ffffff",
  shadow: "0 10px 30px rgba(17,17,17,0.18), 0 1px 4px rgba(17,17,17,0.12)",
  lift: "0 6px 24px rgba(17,17,17,0.08)",
};

export const dark: typeof light = {
  ...light,
  panel: "#2b2d31", picked: "#f4f5f7", onPicked: "#111111", stair: "#43474d",
  skeleton: "#33363b", bg: "#111111", surface: "#1c1d20", muted: "#2a2c30", border: "#33363b", strongBorder: "#80878f", unlit: "#43474d",
  text: "#f4f5f7", secondary: "#b3bac1", primary: "#ff7b2c", pressed: "#ff9350", onPrimary: "#111111",
  tint: "#3b1e0d", onTint: "#ffb48a", success: "#34d399", successBg: "#0f2a20",
  carb: "#6ea0ff", fat: "#f5c33d", warning: "#f5b83d", warningBg: "#2e2410",
  danger: "#ff8a80", dangerBg: "#3a1714",
  glass: "rgba(38,39,43,0.58)", glassEdge: "rgba(255,255,255,0.14)", selected: "rgba(255,255,255,0.17)",
  menuIcon: "#ffffff", menuSurface: "#26272b", bloom: "rgba(255,255,255,0.55)",
  shadow: "0 10px 30px rgba(0,0,0,0.5)", lift: "0 6px 24px rgba(0,0,0,0.35)",
};

/** Bảng màu theo cài đặt sáng hoặc tối của máy. */
export function useTheme() {
  return useColorScheme() === "dark" ? dark : light;
}

export const color = { ...light, subtle: light.tint };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, art: 32 };
export const size = { button: 52, touch: 48, tabBar: 64, icon: 24, thumb: 72, content: 620 };
export const font = {
  display: "Oswald_600SemiBold",
  regular: "BeVietnamPro_400Regular",
  semibold: "BeVietnamPro_600SemiBold",
  bold: "BeVietnamPro_700Bold",
};
const title = { fontFamily: font.display, fontSize: 32, lineHeight: 42, letterSpacing: 0.2, color: color.text };
export const type = StyleSheet.create({
  welcome: title,
  screen: title,
  title: { fontFamily: font.display, fontSize: 22, lineHeight: 30, color: color.text },
  heading: { fontFamily: font.bold, fontSize: 17, lineHeight: 24, color: color.text },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: color.text },
  label: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: color.text },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: color.secondary },
  caption: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: color.secondary },
});
