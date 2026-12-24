import { Image } from "expo-image";
import { memo, useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { encodePng, toBase64 } from "./png";
import { drawStrokes, inkColor, penWidth, strokePath, type Point, type Stroke } from "./signature";

export type PadSize = { width: number; height: number };
export const signaturePng = (strokes: readonly Stroke[], { width, height }: PadSize) =>
  "data:image/png;base64," + toBase64(encodePng(drawStrokes(strokes, width, height)));

const Ink = memo(function Ink({ stroke }: { stroke: Stroke }) {
  return <Path d={strokePath(stroke)} stroke={inkColor} strokeWidth={penWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
});

type Props = {
  strokes: readonly Stroke[]; onChange: (strokes: Stroke[], size: PadSize) => void; height: number; disabled?: boolean;
  /** Chữ ký đã có hoặc ảnh vừa chọn. */
  image?: string;
  /** Đang kéo nét thì trang phải đứng yên. */
  onDrawing: (drawing: boolean) => void;
};

/** Ô ký luôn nền trắng, kể cả khi máy để nền tối, để nét ký giống trên giấy và trên bản PDF. */
export function SignaturePad({ strokes, onChange, height, disabled, image, onDrawing }: Props) {
  const c = useTheme();
  const [stroke, setStroke] = useState<Stroke>([]);
  const drawing = useRef<{ points: Point[]; left: number; top: number }>(undefined);
  const width = useRef(0);

  function begin({ nativeEvent: { locationX, locationY, pageX, pageY } }: GestureResponderEvent) {
    drawing.current = { points: [[locationX, locationY]], left: pageX - locationX, top: pageY - locationY };
    setStroke(drawing.current.points);
    onDrawing(true);
  }
  function move({ nativeEvent: { pageX, pageY, touches } }: GestureResponderEvent) {
    const now = drawing.current;
    // Lòng bàn tay hoặc ngón thứ hai chạm vào thì bỏ qua, không kéo nét sang đó.
    if (!now || touches?.length > 1) return;
    const inside = (value: number, max: number) => Math.min(Math.max(value, 0), max || Infinity);
    const [x, y] = [inside(pageX - now.left, width.current), inside(pageY - now.top, height)];
    const last = now.points.at(-1)!;
    if (Math.hypot(x - last[0], y - last[1]) < 1.5) return;
    now.points = [...now.points, [x, y]];
    setStroke(now.points);
  }
  function finish() {
    const points = drawing.current?.points;
    drawing.current = undefined;
    setStroke([]);
    onDrawing(false);
    if (points) onChange([...strokes, points], { width: width.current, height });
  }

  const drawn = stroke.length ? [...strokes, stroke] : strokes;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={drawn.length || image ? "Ô ký tên, đã ký" : "Ô ký tên, chưa ký"}
      onLayout={({ nativeEvent }) => { width.current = nativeEvent.layout.width; }}
      onStartShouldSetResponder={() => !disabled} onMoveShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={begin} onResponderMove={move} onResponderRelease={finish} onResponderTerminate={finish}
      style={[styles.pad, { height, borderColor: c.strongBorder, backgroundColor: c.white }, disabled && { opacity: 0.7 }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* Câu nhắc nằm dưới đường kẻ dù chữ to phải xuống dòng. Ký rồi thì ẩn chữ, đường kẻ đứng yên. */}
        <View style={styles.guide}>
          <View style={{ height: 1, backgroundColor: c.silver }} />
          <Text style={[type.body, { textAlign: "center", color: c.onPaper }, (drawn.length > 0 || !!image) && { opacity: 0 }]}>
            Ký trong khung này bằng ngón tay
          </Text>
        </View>
        {drawn.length ? (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>{drawn.map((points, index) => <Ink key={index} stroke={points} />)}</Svg>
        ) : !!image && <Image source={{ uri: image }} contentFit="contain" style={styles.image} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { width: "100%", borderRadius: 18, borderWidth: 1.5, overflow: "hidden" },
  guide: { position: "absolute", left: 24, right: 24, bottom: 12, gap: 10 },
  image: { flex: 1, margin: 12 },
});
