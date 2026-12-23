import Constants from "expo-constants";
import { useState, useSyncExternalStore } from "react";
import { Linking, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import type { PushRegistration } from "./registerPush";
import { Text } from "../ui/Text";

const labels = {
  granted: "Đã cấp quyền",
  denied: "Đã tắt trong cài đặt thiết bị",
  undetermined: "Chưa cấp quyền",
  unknown: "Chưa kiểm tra được quyền thông báo",
};

export function PushSettings({ push }: { push: PushRegistration }) {
  const c = useTheme();
  const { permission, busy, message } = useSyncExternalStore(push.subscribe, push.snapshot);
  const [error, setError] = useState("");
  const description = Constants.expoConfig?.extra?.notificationPermission;
  return (
    <View style={[layout.card, { backgroundColor: c.surface }]}>
      <Text style={type.heading} accessibilityRole="header">Thông báo trên thiết bị</Text>
      <Text style={layout.accent} accessibilityLiveRegion="polite">{labels[permission]}</Text>
      {permission === "undetermined" && (
        <>
          <Text style={type.body}>{description ?? "Nhận thông báo khi huấn luyện viên có nhận xét mới."}</Text>
          <Action label="Cho phép thông báo" tone="primary" busy={busy} onPress={() => push.sync(true)} />
        </>
      )}
      {message && <Text style={type.small}>{message}</Text>}
      {(permission === "unknown" || message) && (
        <Action label="Kiểm tra lại" busy={busy} onPress={() => push.sync()} />
      )}
      <Action label="Mở cài đặt thiết bị" disabled={busy} onPress={() => {
        setError("");
        void Linking.openSettings().catch(() => setError("Hãy mở cài đặt thiết bị và chọn HT Coaching."));
      }} />
      {error ? <Notice>{error}</Notice> : null}
    </View>
  );
}
