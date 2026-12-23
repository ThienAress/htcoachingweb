import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { light, useTheme } from "../theme";

/** Chữ theo nền sáng hoặc tối. Các kiểu trong `type` mang sẵn màu của bảng sáng nên được đổi ở đây. */
export function Text({ style, ...props }: TextProps) {
  const c = useTheme();
  if (c === light) return <NativeText style={style} {...props} />;
  const flat = StyleSheet.flatten(style);
  const color = flat?.color === light.text ? c.text : flat?.color === light.secondary ? c.secondary
    : flat?.color === light.primary ? c.primary : flat?.color;
  return <NativeText style={color === flat?.color ? style : [flat, { color }]} {...props} />;
}
