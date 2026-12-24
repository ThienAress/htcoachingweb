import { StatusBar } from "expo-status-bar";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { font, size, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Text } from "../ui/Text";
import { useReducedMotion } from "../ui/useAccessibility";
import { useAndroidBack } from "../ui/useAndroidBack";
import { wordmark } from "../ui/welcomeArt";
import { IntroBarbell } from "./IntroBarbell";
import { column } from "./Scene";
import { slides } from "./slides";

const last = slides.length - 1;

/** Bốn màn giới thiệu trước khi đăng nhập lần đầu: vuốt ngang hoặc bấm Tiếp. */
export function IntroScreen({ onDone }: { onDone: () => void }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const safe = useContext(SafeAreaInsetsContext);
  const still = useReducedMotion();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  // Đang tự cuộn tới màn này. Vị trí giữa đường không được đổi số màn ngược lại.
  const heading = useRef<number>(undefined);
  const spoken = useRef(0);
  const [page, setPage] = useState(0);
  const low = height < 720;
  const tablet = width >= 700;
  const bar = Math.max(low ? 14 : 26, (safe?.top ?? 0) + 4);

  function go(next: number) {
    heading.current = next;
    setPage(next);
    pager.current?.scrollTo({ x: next * width, animated: !still });
  }

  const now = useRef(0);
  useLayoutEffect(() => { now.current = page; }, [page]);
  // Xoay máy hoặc chia đôi màn hình: giữ đúng màn đang xem.
  useLayoutEffect(() => {
    heading.current = now.current;
    pager.current?.scrollTo({ x: now.current * width, animated: false });
  }, [width]);
  useEffect(() => {
    const slide = slides[page];
    if (!slide || spoken.current === page) return;
    spoken.current = page;
    AccessibilityInfo.announceForAccessibility(slide.title.replace("\n", " ") + ". " + slide.text);
  }, [page]);
  useAndroidBack(page ? () => go(page - 1) : undefined);

  const body = tablet ? { fontSize: 18, lineHeight: 27 } : { fontSize: 16, lineHeight: 25 };
  // Giữ chỗ cho mô tả dài nhất để tiêu đề các màn đứng cùng một hàng.
  const lines = width < 360 ? 3 : 2;
  const title = low ? { fontSize: 30, lineHeight: 40 } : tablet && height >= 1000 ? { fontSize: 44, lineHeight: 58 } : { fontSize: 36, lineHeight: 48 };
  return (
    <View style={{ flex: 1, overflow: "hidden", backgroundColor: c.ink }}>
      <StatusBar style="light" />
      <ScrollView ref={pager} testID="intro-pager" horizontal pagingEnabled bounces={false} overScrollMode="never" showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16} style={styles.pager}
        onScrollBeginDrag={() => { heading.current = undefined; }}
        onScroll={event => {
          const next = Math.min(last, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)));
          if (heading.current === undefined) setPage(next);
          else if (heading.current === next) heading.current = undefined;
        }}>
        {slides.map(({ title: name, text, Art }, i) => (
          <View key={name} style={{ width, flexGrow: 1 }} accessibilityElementsHidden={i !== page} aria-hidden={i !== page}
            importantForAccessibility={i === page ? "auto" : "no-hide-descendants"}>
            <Art top={bar + size.touch + (low ? 6 : 22)} />
            <View style={styles.words}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.1} style={[styles.title, title, { color: c.white }]}>{name}</Text>
              <Text maxFontSizeMultiplier={1.6}
                style={[styles.text, body, { color: c.silver, minHeight: lines * body.lineHeight * Math.min(fontScale, 1.6) }]}>{text}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bar, { top: bar }]} pointerEvents="box-none">
        <View accessible accessibilityRole="image" accessibilityLabel="HT Coaching">
          <SvgXml xml={wordmark.replaceAll("#111111", c.white)} width={165} height={27} />
        </View>
        {page < last && (
          <Pressable accessibilityRole="button" accessibilityLabel="Bỏ qua phần giới thiệu" onPress={onDone}
            style={({ pressed }) => [styles.skip, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.skipLabel, { color: c.white }]}>Bỏ qua</Text>
          </Pressable>
        )}
      </View>
      <View style={[styles.foot, { paddingBottom: Math.max(low ? 18 : 32, (safe?.bottom ?? 0) + 12) }]}>
        <IntroBarbell page={page} total={slides.length} still={still} />
        <View style={styles.action}>
          {page < last
            ? <Action big tone="white" label="Tiếp" onPress={() => go(page + 1)} />
            : <Action big tone="white" label="Bắt đầu" style={{ backgroundColor: c.brand }} onPress={onDone} />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
  words: { width: "100%", maxWidth: column, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, gap: 8 },
  title: { fontFamily: font.display },
  text: { fontFamily: font.regular },
  bar: { position: "absolute", left: 24, right: 12, minHeight: size.touch, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  skip: { minHeight: size.touch, minWidth: size.touch, justifyContent: "center", paddingHorizontal: 12 },
  skipLabel: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  foot: { gap: 11, paddingTop: 16 },
  action: { width: "100%", maxWidth: column, alignSelf: "center", paddingHorizontal: 24 },
});
