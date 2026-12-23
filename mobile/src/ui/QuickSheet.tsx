import { router } from "expo-router";
import Camera from "lucide-react-native/icons/camera";
import NotebookPen from "lucide-react-native/icons/notebook-pen";
import Pencil from "lucide-react-native/icons/pencil";
import ScanLine from "lucide-react-native/icons/scan-line";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from "react-native-svg";
import { useMealLaunch } from "../meals/MealLaunch";
import { font, type, useTheme } from "../theme";
import { ListRow, SlideIn } from "./Surfaces";
import { Text } from "./Text";
import { meal } from "./welcomeArt";

export function MealCover() {
  const c = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
      <SvgXml xml={meal} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="cover" x1="0" y1="0" x2="0" y2="1">
            <Stop stopColor={c.ink} stopOpacity={0.08} />
            <Stop offset={0.55} stopColor={c.ink} stopOpacity={0.72} />
            <Stop offset={1} stopColor={c.ink} stopOpacity={0.82} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cover)" />
      </Svg>
    </View>
  );
}

type Props = {
  close: () => void; scan: boolean; dateKey?: string;
  reduced: boolean; bottom: number; maxHeight: number;
};

export function QuickSheet({ close, scan, dateKey, reduced, bottom, maxHeight }: Props) {
  const c = useTheme();
  const launch = useMealLaunch();
  function open(kind: "camera" | "text" | "scan" | "journal") {
    close();
    if (kind === "journal") router.push({ pathname: "/journal", params: { panel: "day", dateKey: "" } });
    else launch?.start({ kind }, dateKey);
  }
  const choices = [
    { kind: "scan", label: "Quét món ăn", hint: "Ước tính calo từ ảnh", Icon: ScanLine },
    { kind: "text", label: "Ghi bằng chữ", hint: "Từ thực đơn hoặc tự nhập", Icon: Pencil },
    { kind: "journal", label: "Nhật ký hôm nay", hint: "Giấc ngủ, năng lượng, thói quen", Icon: NotebookPen },
  ] as const;
  return (
    <SlideIn reduced={reduced} style={[styles.sheet, { bottom, maxHeight, backgroundColor: c.surface }]}>
      <ScrollView accessibilityLabel="Ghi nhanh" keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.entries}>
        <Pressable onPress={() => open("camera")} accessibilityRole="button" accessibilityLabel="Chụp bữa ăn"
          accessibilityHint="Gửi ảnh cho HLV" style={[styles.photo, { backgroundColor: c.ink }]}>
          <MealCover />
          <View style={[styles.camera, { backgroundColor: c.brand }]}>
            <Camera size={26} strokeWidth={2.2} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.white }]}>Chụp bữa ăn</Text>
            <Text style={[type.body, { color: c.white }]}>Gửi ảnh cho HLV</Text>
          </View>
        </Pressable>
        {choices.filter(item => scan || item.kind !== "scan").map(({ kind, label, hint, Icon }, i) => (
          <ListRow key={kind} title={label} hint={hint} flat divider={i > 0} onPress={() => open(kind)}
            style={{ paddingVertical: 12 }} leading={
              <View style={[styles.circle, { backgroundColor: c.muted }]}><Icon size={24} color={c.text} /></View>
            } />
        ))}
      </ScrollView>
    </SlideIn>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, borderRadius: 30, overflow: "hidden" },
  entries: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 32 },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  camera: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  photo: { minHeight: 148, flexDirection: "row", alignItems: "flex-end", padding: 16, gap: 12,
    borderRadius: 20, overflow: "hidden" },
});
