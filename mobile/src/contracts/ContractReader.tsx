import { memo, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { size, useTheme } from "../theme";
import { useContentBottom } from "../ui/insets";
import { Header, Sheet } from "../ui/Surfaces";
import { ContractText } from "./ContractText";
import type { ContractContent } from "./labels";

const Content = memo(ContractText);

type Props = {
  title: string; backLabel?: string; onBack?: () => void; contract: ContractContent; clientEmpty: string;
  /** Nút nằm cố định ở đáy. `done` là đã kéo tới cuối. */
  footer?: (done: boolean) => ReactNode;
  /** Có thanh cho biết đã đọc tới đâu. */
  tracked?: boolean; onEnd?: () => void;
};

/** Màn đọc toàn văn hợp đồng, dùng cho HLV xem trước và khách đọc trước khi ký. */
export function ContractReader({ title, backLabel, onBack, contract, clientEmpty, footer, tracked, onEnd }: Props) {
  const c = useTheme();
  const bottom = useContentBottom();
  const [read, setRead] = useState(0);
  const area = useRef({ view: 0, content: 0, offset: 0, ended: false });

  function measure(part: Partial<{ view: number; content: number; offset: number }>) {
    const now = Object.assign(area.current, part);
    if (!now.view || !now.content) return;
    const seen = now.offset + now.view;
    const ended = seen >= now.content - 24;
    setRead(old => Math.max(old, ended ? 100 : Math.min(99, Math.round(seen / now.content * 100))));
    if (ended && !now.ended) {
      now.ended = true;
      onEnd?.();
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      <View style={styles.content}>
        <Header title={title} backLabel={backLabel} onBack={onBack} />
        {tracked && (
          <View style={[styles.track, { backgroundColor: c.border }]} accessibilityRole="progressbar" accessibilityLabel={"Đã đọc " + read + "%"}
            accessibilityValue={{ min: 0, max: 100, now: read }}>
            <View style={[styles.fill, { width: `${read}%`, backgroundColor: c.brand }]} />
          </View>
        )}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} scrollEventThrottle={64} accessibilityLabel="Nội dung hợp đồng"
        onLayout={({ nativeEvent }) => measure({ view: nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => measure({ content })}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) =>
          measure({ offset: contentOffset.y, content: contentSize.height, view: layoutMeasurement.height })}>
        <Sheet one flat style={[styles.content, { gap: 26, paddingBottom: footer ? 30 : bottom }]}>
          <Content contract={contract} clientEmpty={clientEmpty} />
        </Sheet>
      </ScrollView>
      {footer && (
        <View style={{ backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.border }}>
          <View style={[styles.content, styles.footer, { paddingBottom: bottom }]}>{footer(read === 100)}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { width: "100%", maxWidth: size.content, alignSelf: "center" },
  scroll: { flexGrow: 1 },
  track: { height: 8, borderRadius: 4, overflow: "hidden", marginHorizontal: 20, marginBottom: 12 },
  fill: { height: "100%", borderRadius: 4 },
  footer: { gap: 10, paddingHorizontal: 20, paddingTop: 12 },
});
