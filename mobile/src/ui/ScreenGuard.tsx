import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import { Component, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action, Page } from "./controls";
import { Text } from "./Text";

function Broken({ reopen, leave }: { reopen: () => void; leave?: () => void }) {
  const c = useTheme();
  return (
    <Page tab>
      <View style={styles.body}>
        <RotateCcw size={44} color={c.primary} />
        <Text accessibilityRole="header" style={[type.title, styles.title, { color: c.text }]}>Màn này vừa gặp lỗi</Text>
        <Text accessibilityRole="alert" style={[type.body, styles.text, { color: c.secondary }]}>
          Dữ liệu đã gửi vẫn còn. Nếu mở lại vẫn lỗi, hãy đóng app rồi vào lại.
        </Text>
        <Action label="Mở lại" tone="primary" style={styles.action} onPress={reopen} />
        {leave && <Action label="Về trang chủ" tone="link" onPress={leave} />}
      </View>
    </Page>
  );
}

/** `leave` là lối ra cho màn không có menu ở đáy. */
type Props = { children: ReactNode; leave?: () => void };

/** Một màn lỗi lúc dựng thì báo tại chỗ. Không có lớp này thì cả app tắt trên máy của khách. */
export class ScreenGuard extends Component<Props, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    const { children, leave } = this.props;
    return this.state.broken ? <Broken leave={leave} reopen={() => this.setState({ broken: false })} /> : children;
  }
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 24 },
  title: { textAlign: "center", marginTop: 8 },
  text: { textAlign: "center", fontSize: 16, lineHeight: 24 },
  action: { minWidth: 180, alignSelf: "center", marginTop: 14 },
});
