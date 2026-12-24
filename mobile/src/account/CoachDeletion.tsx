import Mail from "lucide-react-native/icons/mail";
import Phone from "lucide-react-native/icons/phone";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { supportEmail, supportPhone, useOutsideLink } from "../links";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

const effects = [
  "Bạn không đăng nhập được nữa, trên mọi thiết bị.",
  "Hồ sơ HLV và dữ liệu cá nhân của bạn bị xóa.",
  "Đơn hàng, hợp đồng và giao dịch vẫn được giữ để đối soát.",
];

function requestMail(name: string, email: string | null) {
  const body = "Tôi là HLV " + name + (email ? ", email đăng nhập " + email : "")
    + ".\nTôi muốn xóa tài khoản HT Coaching. Nhờ HT Coaching chuyển khách của tôi sang HLV khác rồi xóa giúp tôi.";
  return "mailto:" + supportEmail + "?subject=" + encodeURIComponent("Yêu cầu xóa tài khoản HLV") + "&body=" + encodeURIComponent(body);
}

/** HLV còn khách nên không tự xóa được như khách: màn này chỉ rõ cách gửi yêu cầu. */
export function CoachDeletion({ back }: { back: () => void }) {
  const c = useTheme();
  const { profile } = useMember();
  const { problem, open } = useOutsideLink();
  return (
    <Page tab edge>
      <Header title="Xóa tài khoản" onBack={back} />
      <Sheet one flat style={{ gap: 24 }}>
        <View style={{ gap: 8 }}>
          <Text style={[type.title, { color: c.text }]} accessibilityRole="header">{"Tài khoản HLV cần HT Coaching xóa\u00a0giúp"}</Text>
          <Text style={[type.body, { color: c.text }]}>
            Khách, lịch dạy và giáo án đang gắn với bạn. HT Coaching chuyển khách sang HLV khác trước, rồi mới xóa tài khoản.
          </Text>
        </View>
        <View style={{ gap: 12 }}>
          <Text style={[type.heading, { color: c.text }]} accessibilityRole="header">Khi tài khoản bị xóa</Text>
          {effects.map(item => (
            <View key={item} style={styles.item}>
              <View style={[styles.dot, { backgroundColor: c.brand }]} />
              <Text style={[type.body, { flex: 1, color: c.text }]}>{item}</Text>
            </View>
          ))}
        </View>
        <View style={{ gap: 12 }}>
          {!!problem && <Notice>{problem}</Notice>}
          <Action big tone="primary" label="Gửi email yêu cầu" icon={<Mail size={20} color={c.onPrimary} />}
            onPress={() => open(requestMail(profile.name.trim(), profile.email), "Chưa mở được ứng dụng email. Hãy viết tới " + supportEmail + ".")} />
          <Action big label={"Gọi " + supportPhone} icon={<Phone size={20} color={c.text} />}
            onPress={() => open("tel:" + supportPhone.replaceAll(" ", ""), "Máy này chưa gọi được. Hãy dùng điện thoại khác gọi " + supportPhone + ".")} />
          <Text style={[type.small, { color: c.secondary }]}>
            Email được soạn sẵn tên và địa chỉ đăng nhập của bạn. Bạn chỉ cần bấm gửi.
          </Text>
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: "row", gap: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
});
