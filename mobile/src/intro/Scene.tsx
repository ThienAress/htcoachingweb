import { Image, type ImageProps } from "expo-image";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions, type TextProps } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { dark, font, light } from "../theme";
import { ArtText } from "../ui/Text";

/** Bề ngang của cảnh theo bản thiết kế; cả cảnh phóng hoặc thu theo máy. */
export const stage = 342;
/** Bề ngang tối đa của cột nội dung trên máy tính bảng, kể cả lề 24 mỗi bên. */
export const column = 520;
const tall = 362;
const low = 262;

export function Ink({ style, ...props }: TextProps) {
  return <ArtText style={[styles.ink, style]} {...props} />;
}

type Photo = { source: ImageProps["source"]; position: ImageProps["contentPosition"]; shade: [offset: number, opacity: number][] };
type Props = {
  id: string;
  /** Khoảng trên cùng dành cho tên app và nút Bỏ qua. */
  top: number;
  photo?: Photo;
  /** `short` là khi máy thấp, cảnh bớt chi tiết để chữ không bị thu quá nhỏ. `edge` là khoảng từ cảnh ra mép màn. */
  children: (room: { short: boolean; edge: number }) => ReactNode;
};

export function Scene({ id, top, photo, children }: Props) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const wide = Math.min((Math.min(width, column) - 48) / stage, 1.4);
  const room = Math.max(0, height - top - 8);
  const short = height > 0 && room < tall * wide * 0.86;
  const drawn = short ? low : tall;
  const k = height > 0 ? Math.min(wide, room / drawn) : wide;
  return (
    <View style={styles.scene} onLayout={event => setHeight(event.nativeEvent.layout.height)}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {photo && (
        <>
          <Image source={photo.source} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={photo.position} accessible={false} />
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} accessible={false}>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                {photo.shade.map(([offset, opacity]) => (
                  <Stop key={offset} offset={offset} stopColor={light.ink} stopOpacity={opacity} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={"url(#" + id + ")"} />
          </Svg>
        </>
      )}
      <View style={[styles.stage, { left: (width - stage) / 2, top: top + Math.max(0, room - drawn * k) / 2, opacity: height ? 1 : 0, transform: [{ scale: k }] }]}>
        {children({ short, edge: (width / Math.max(k, 0.1) - stage) / 2 })}
      </View>
    </View>
  );
}

export const card = StyleSheet.create({
  white: { backgroundColor: light.white, borderRadius: 24 },
  name: { fontFamily: font.bold, fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 21, color: light.secondary },
  number: { fontFamily: font.display },
  onDark: { color: dark.text },
});

const styles = StyleSheet.create({
  scene: { flex: 1, overflow: "hidden" },
  stage: { position: "absolute", width: stage, transformOrigin: "50% 0%" },
  ink: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: light.text },
});
