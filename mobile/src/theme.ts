import { StyleSheet } from "react-native";

// Bảng sáng và kích thước của prototypes/app-gd3/assets/ht-canvas.css, đơn vị dp.
export const color = {
  ink: "#111111", primary: "#c94300", pressed: "#a63700", subtle: "#fff1e8",
  bg: "#f8f9fa", surface: "#ffffff", muted: "#f1f3f5", border: "#dee2e6", strongBorder: "#7c858e",
  text: "#212529", secondary: "#5c636a",
  success: "#047857", successBg: "#e8f6ef", danger: "#b3261e", dangerBg: "#fdecea",
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, art: 32 };
export const size = { button: 52, touch: 48, tabBar: 64, icon: 24, thumb: 72 };
export const font = {
  display: "Oswald_600SemiBold",
  regular: "BeVietnamPro_400Regular",
  semibold: "BeVietnamPro_600SemiBold",
  bold: "BeVietnamPro_700Bold",
};
export const type = StyleSheet.create({
  welcome: {
    fontFamily: font.display, fontSize: 34, lineHeight: 42, letterSpacing: 0.5,
    color: color.text, textTransform: "uppercase",
  },
  screen: {
    fontFamily: font.display, fontSize: 28, lineHeight: 36, letterSpacing: 0.5,
    color: color.text, textTransform: "uppercase",
  },
  title: { fontFamily: font.bold, fontSize: 22, lineHeight: 30, color: color.text },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 26, color: color.text },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: color.secondary },
  label: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24, color: color.text },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.secondary },
  caption: { fontFamily: font.semibold, fontSize: 12, lineHeight: 18, color: color.secondary },
});
