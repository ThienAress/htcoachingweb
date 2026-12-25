import type { ReactNode } from "react";
import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { light, useTheme } from "../theme";

const unit = /(\d) (?=(?:kg|g|cm|kcal|ml|lít|phút|giây)(?![\wÀ-ỹ]))/g;

/** Số và đơn vị không tách ra hai dòng trên máy hẹp hoặc khi phóng chữ. */
function keepUnits(children: ReactNode): ReactNode {
  const parts = Array.isArray(children) ? children as ReactNode[] : [children];
  if (parts.some(part => part && typeof part === "object")) return children;
  const text = parts.filter(part => typeof part === "string" || typeof part === "number").join("");
  const joined = text.replace(unit, "$1\u00a0");
  return joined === text ? children : joined;
}

/** Chữ theo nền sáng hoặc tối. Các kiểu trong `type` mang sẵn màu của bảng sáng nên được đổi ở đây. */
export function Text({ style, children, ...props }: TextProps) {
  const c = useTheme();
  const content = keepUnits(children);
  if (c === light) return <NativeText style={style} {...props}>{content}</NativeText>;
  const flat = StyleSheet.flatten(style);
  const color = flat?.color === light.text ? c.text : flat?.color === light.secondary ? c.secondary
    : flat?.color === light.primary ? c.primary : flat?.color;
  return <NativeText style={color === flat?.color ? style : [flat, { color }]} {...props}>{content}</NativeText>;
}

/** Chữ trong hình minh hoạ có nền cố định: giữ đúng màu đã đặt và không phóng theo cỡ chữ của máy. */
export function ArtText(props: TextProps) {
  return <NativeText allowFontScaling={false} {...props} />;
}
