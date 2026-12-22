import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import ExternalLink from "lucide-react-native/icons/external-link";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { color, radius, size, space, type } from "../src/theme";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";

const accountUrl = "https://staging--htcoachingweb.netlify.app/account";

export default function StagingAccount() {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  async function openAccount() {
    setOpening(true);
    setFailed(false);
    try {
      await Linking.openURL(accountUrl);
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <Page tab>
      <Text style={type.screen} accessibilityRole="header">Tài khoản</Text>
      <View style={layout.card}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <CircleUserRound size={32} color={color.primary} />
          </View>
          <View style={layout.fill}>
            <Text style={type.heading}>HT Coaching Staging</Text>
            <Text style={type.small}>Chế độ khách trên Expo Go</Text>
          </View>
        </View>
        <Text style={type.body}>Đăng nhập trên web để xem hồ sơ và đơn hàng.</Text>
        <Action label="Mở tài khoản trên web" tone="primary" busy={opening} onPress={openAccount}
          icon={<ExternalLink color={color.surface} size={20} />} />
        {failed && <Notice>Chưa mở được trình duyệt. Hãy thử lại.</Notice>}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.xs },
  avatar: {
    width: size.button, height: size.button, borderRadius: radius.lg, backgroundColor: color.subtle,
    alignItems: "center", justifyContent: "center",
  },
});
