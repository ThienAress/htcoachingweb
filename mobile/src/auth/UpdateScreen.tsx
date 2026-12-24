import Constants from "expo-constants";
import ArrowDownToLine from "lucide-react-native/icons/arrow-down-to-line";
import { useState, type ReactNode } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Text } from "../ui/Text";

function store() {
  const config = Constants.expoConfig;
  if (Platform.OS === "android") {
    const id = config?.android?.package;
    return { name: "Google Play", url: id && "https://play.google.com/store/apps/details?id=" + id };
  }
  const id: unknown = config?.extra?.iosAppId;
  return { name: "App Store", url: typeof id === "string" && /^\d+$/.test(id) ? "https://apps.apple.com/app/id" + id : undefined };
}

/** Máy chủ không còn nhận bản đang cài. `children` là nút đăng xuất, chỉ có khi đang có phiên. */
export function UpdateScreen({ children }: { children?: ReactNode }) {
  const c = useTheme();
  const { name, url } = store();
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    try {
      if (!url) throw new Error("Missing store link");
      await Linking.openURL(url);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Page>
      <View style={styles.main}>
        <View style={[styles.icon, { backgroundColor: c.tint }]}><ArrowDownToLine size={32} color={c.onTint} /></View>
        <View style={{ gap: 12 }}>
          <Text style={[type.screen, { fontSize: 28, lineHeight: 36, color: c.text }]} accessibilityRole="header">Cập nhật app để dùng tiếp</Text>
          <Text style={[type.body, { color: c.text }]}>Bản đang cài đã cũ. Bản mới có các sửa lỗi quan trọng.</Text>
          {!!children && (
            <Text style={[type.body, { color: c.text }]}>
              Dữ liệu của bạn vẫn còn nguyên. Bữa ăn đang chờ gửi sẽ được gửi sau khi cập nhật.
            </Text>
          )}
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {failed && <Notice>{"Chưa mở được " + name + ". Hãy tự mở " + name + " rồi tìm HT Coaching."}</Notice>}
        <Action big tone="primary" label={"Mở " + name + " để cập nhật"} onPress={() => { void open(); }} />
        {children}
        {!!children && (
          <Text style={[type.small, { color: c.secondary, textAlign: "center" }]}>Đăng xuất sẽ bỏ bữa ăn chưa gửi trên máy này.</Text>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  main: { flexGrow: 1, justifyContent: "center", gap: 20 },
  icon: { width: 72, height: 72, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
