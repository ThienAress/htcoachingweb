import CircleCheck from "lucide-react-native/icons/circle-check";
import CloudOff from "lucide-react-native/icons/cloud-off";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import WifiOff from "lucide-react-native/icons/wifi-off";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { font, size, type, useTheme } from "../theme";
import { Text } from "./Text";

/** Vàng là điều cần biết, đỏ là việc vừa bấm chưa xong, xanh là đã xong, trắng là một phần của màn chưa tải được. */
const looks = {
  error: [TriangleAlert, "danger", "dangerBg"],
  warning: [TriangleAlert, "warning", "warningBg"],
  offline: [WifiOff, "warning", "warningBg"],
  success: [CircleCheck, "success", "successBg"],
  part: [CloudOff, "secondary", "surface"],
} as const;

// Câu đầu in đậm để liếc qua là hiểu. Chỉ có một câu thì đậm tới dấu phẩy đầu tiên.
const opening = /^.+?[.!?](?=\s+\S)|^[^,]+,(?=\s)/;

export type NoticeProps = {
  children: string;
  success?: boolean;
  tone?: keyof typeof looks;
  /** Nút nhỏ bên phải, xuống dưới chữ khi màn hẹp hoặc chữ to. */
  action?: ReactNode;
};

export function Notice({ children, success, tone = success ? "success" : "error", action }: NoticeProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [Icon, ink, background] = looks[tone];
  const first = opening.exec(children)?.[0] ?? children;
  const rest = children.slice(first.length);
  const below = !!action && Math.min(width, size.content) / fontScale < 340;
  return (
    <View style={[styles.box, { backgroundColor: c[background] }, tone === "part" && { borderWidth: 1, borderColor: c.border }]}>
      <View style={styles.row}>
        <Icon size={22} color={c[ink]} />
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={[type.body, { flex: 1, color: c.text, fontFamily: font.semibold }]}>
          {first}
          {!!rest && <Text style={{ color: c.text, fontFamily: type.body.fontFamily }}>{rest}</Text>}
        </Text>
        {!below && action}
      </View>
      {below && <View style={styles.below}>{action}</View>}
    </View>
  );
}

/** Lỗi của một ô, nằm ngay dưới ô đó. */
export function Problem({ children }: { children?: string | false }) {
  const c = useTheme();
  if (!children) return null;
  return <Text accessibilityRole="alert" style={[type.small, styles.problem, { color: c.danger }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  box: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  below: { flexDirection: "row", paddingLeft: 34 },
  problem: { fontSize: 14, lineHeight: 20 },
});
