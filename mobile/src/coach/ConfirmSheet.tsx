import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { BottomSheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

type Props = {
  title: string; text?: string; strong?: string; confirm: string; cancel: string; onConfirm: () => void; close: () => void;
  danger?: boolean; busy?: boolean; disabled?: boolean; error?: string; children?: ReactNode;
};

/** Hỏi lại trước việc không quay lại được: gửi, hoàn thành, xóa hoặc bỏ phần đang soạn. */
export function ConfirmSheet({ title, text, strong, confirm, cancel, onConfirm, close, danger, busy, disabled, error, children }: Props) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const leave = () => { if (!busy) close(); };
  return (
    <BottomSheet label={title} close={leave} backdropColor={c.shade}>
      <Text style={[type.title, { color: c.text }]} accessibilityRole="header">{title}</Text>
      {!!text && <Text style={[type.body, { color: c.secondary }]}>{text}</Text>}
      {children}
      {!!strong && <Text style={[type.label, { color: c.text }]}>{strong}</Text>}
      {!!error && <Notice>{error}</Notice>}
      <View style={{ flexDirection: width / fontScale < 340 ? "column" : "row", gap: 12 }}>
        <Action label={cancel} big style={styles.half} disabled={busy} onPress={leave} />
        <Action label={confirm} accessibilityLabel={"Xác nhận: " + confirm} big tone="primary" busy={busy} disabled={disabled}
          style={[styles.half, danger && { backgroundColor: c.danger }]} onPress={onConfirm} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  half: { flexGrow: 1, flexShrink: 1, width: "auto", minWidth: "45%" },
});
