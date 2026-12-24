import NetInfo from "@react-native-community/netinfo";
import CloudOff from "lucide-react-native/icons/cloud-off";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import WifiOff from "lucide-react-native/icons/wifi-off";
import { StyleSheet, View } from "react-native";
import { ApiError, causeOf, userMessage } from "../api/client";
import { type, useTheme } from "../theme";
import { Action } from "./controls";
import { dateTime, hour, vietnamDateKey } from "./dates";
import { Notice } from "./Notice";
import { Text } from "./Text";

const icons = { offline: WifiOff, busy: CloudOff, other: TriangleAlert };

function parts(loading: string) {
  const [, verb, thing] = /^Đang (tải|mở|tính|kiểm tra) (.+?)…?$/.exec(loading) ?? [];
  return { verb: verb ?? "tải", thing: thing ?? "dữ liệu" };
}

/** "Đang tải gói tập…" thành "Chưa tải được gói tập". */
export function failedTitle(loading: string) {
  const { verb, thing } = parts(loading);
  return `Chưa ${verb} được ${thing}`;
}

/** Bản đang xem được tải lúc nào. Đã sang ngày khác thì ghi cả ngày. */
export function loadedText(loading: string, loadedAt: number) {
  const { verb, thing } = parts(loading);
  const at = new Date(loadedAt);
  return `Đây là ${verb === "tải" || verb === "mở" ? thing : "dữ liệu"} tải lúc ` +
    (vietnamDateKey(at) === vietnamDateKey() ? hour : dateTime).format(at) + ".";
}

type Props = {
  error: unknown;
  /** Câu của lúc đang tải, dùng để đặt tên phần chưa tải được. */
  loading?: string;
  title?: string;
  offlineHint?: string;
  retry: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** Lời đọc của nút khi trên màn có thể có vài phần cùng chưa tải được. */
  spoken?: string;
  /** Phần còn lại của màn vẫn dùng được: thẻ gọn ngay tại chỗ, không chiếm cả màn. */
  part?: boolean;
  /** Đang xem bản đã tải từ lúc này. */
  loadedAt?: number;
};

/** Khung báo lỗi khi tải dữ liệu, dùng chung cho mọi màn. */
export function LoadFailure({
  error, loading = "", title = failedTitle(loading), offlineHint, retry, busy, disabled, spoken, part, loadedAt,
}: Props) {
  const c = useTheme();
  const cause = causeOf(error);
  const offline = cause === "offline";
  if (part || loadedAt) {
    const known = loadedAt ? loadedText(loading, loadedAt) : "";
    return (
      <Notice tone={offline ? "offline" : "part"} action={
        <Action small label="Thử lại" accessibilityLabel={spoken} busy={busy} disabled={disabled} onPress={retry}
          style={offline && { backgroundColor: c.surface }} />
      }>
        {offline ? "Đang mất mạng. " + (known || title + ".")
          : known ? "Chưa tải được bản mới. " + known
            : title + "." + (cause === "other" ? " " + userMessage(error) : "")}
      </Notice>
    );
  }
  const Icon = icons[cause];
  return (
    <View style={styles.block}>
      <Icon size={44} color={c.primary} />
      <Text accessibilityRole="header" style={[type.title, styles.title, { color: c.text }]}>{title}</Text>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[type.body, styles.text, { color: c.secondary }]}>
        {offline ? offlineHint ?? "Đang mất mạng.\nKiểm tra Wi-Fi hoặc dữ liệu di động."
          : cause === "busy" ? "HT Coaching đang bận.\nBạn thử lại sau ít phút." : userMessage(error)}
      </Text>
      <Action label="Thử lại" tone="primary" busy={busy} disabled={disabled} onPress={retry} style={styles.action} />
    </View>
  );
}

const noNetwork = new ApiError("", 0);

/** Màn chỉ xem được khi có mạng. Có mạng lại thì màn tự hiện, nút dành cho người muốn dò lại ngay. */
export function OfflineBlock({ title }: { title: string }) {
  return <LoadFailure error={noNetwork} title={title} retry={() => { void NetInfo.refresh(); }} />;
}

const styles = StyleSheet.create({
  block: { alignItems: "center", gap: 10, paddingTop: 44, paddingHorizontal: 16, paddingBottom: 24 },
  title: { textAlign: "center", marginTop: 8 },
  text: { textAlign: "center", fontSize: 16, lineHeight: 24 },
  action: { minWidth: 180, alignSelf: "center", marginTop: 14 },
});
