import { useRouter } from "expo-router";
import { type } from "../src/theme";
import { Text } from "../src/ui/Text";
import { Action, Page } from "../src/ui/controls";
import { Header } from "../src/ui/Surfaces";

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Page tab>
      <Header title="Không tìm thấy trang" back={false} style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <Text style={type.body}>Trang này không còn, hoặc tài khoản của bạn chưa mở phần này.</Text>
      <Action label="Về trang chủ" tone="primary" onPress={() => router.replace("/")} />
    </Page>
  );
}
