import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DeviceSession } from "@htcoaching/contracts";
import Check from "lucide-react-native/icons/check";
import Monitor from "lucide-react-native/icons/monitor";
import Smartphone from "lucide-react-native/icons/smartphone";
import { useRef } from "react";
import { AccessibilityInfo, Alert, StyleSheet, Text, View } from "react-native";
import { userMessage } from "../api/client";
import type { Session } from "../auth/session";
import { color, radius, space, type } from "../theme";
import { Action, Loading, Notice } from "../ui/controls";

const platform = { web: "Trình duyệt web", ios: "Ứng dụng iPhone", android: "Ứng dụng Android" };
const dateTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
});

type Props = {
  accountId: string;
  session: Pick<Session, "listDevices" | "revokeDevice">;
  disabled?: boolean;
};

type DeviceProps = {
  device: DeviceSession;
  disabled: boolean;
  busy: boolean;
  onLogout: () => void;
};

function Device({ device, disabled, busy, onLogout }: DeviceProps) {
  const Icon = device.clientType === "web" ? Monitor : Smartphone;
  const label = device.deviceLabel || "Thiết bị không xác định";
  const signedIn = dateTime.format(new Date(device.createdAt));
  return (
    <View style={styles.device}>
      <View style={styles.identity}>
        <View style={styles.icon}><Icon color={color.primary} size={22} /></View>
        <View style={styles.name}>
          <Text style={type.label}>{label}</Text>
          <Text style={type.small}>{platform[device.clientType]}</Text>
          {device.current && (
            <View style={styles.badge}>
              <Check color={color.success} size={15} />
              <Text style={[type.caption, styles.current]}>Thiết bị này</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.dates}>
        <View>
          <Text style={type.caption}>Dùng gần nhất</Text>
          <Text style={[type.small, styles.time]}>{dateTime.format(new Date(device.lastUsedAt))}</Text>
        </View>
        <View>
          <Text style={type.caption}>Đăng nhập lúc</Text>
          <Text style={[type.small, styles.time]}>{signedIn}</Text>
        </View>
      </View>
      {!device.current && (
        <Action label="Đăng xuất" accessibilityLabel={`Đăng xuất ${label}, đăng nhập lúc ${signedIn}`}
          disabled={disabled} busy={busy} onPress={onLogout} />
      )}
    </View>
  );
}

export function Devices({ accountId, session, disabled = false }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ["devices", accountId];
  const query = useQuery({ queryKey, queryFn: () => session.listDevices(), retry: false });
  const submitting = useRef(false);
  const revoke = useMutation({
    mutationFn: (id: string | null) => session.revokeDevice(id),
    retry: false,
    onSuccess: async count => {
      await queryClient.invalidateQueries({ queryKey, exact: true });
      AccessibilityInfo.announceForAccessibility(`Đã đăng xuất ${count} thiết bị.`);
    },
    onSettled: () => { submitting.current = false; },
  });
  const blocked = disabled || revoke.isPending;

  function confirm(device: DeviceSession | null) {
    if (device?.current || blocked || submitting.current) return;
    const title = device ? "Đăng xuất thiết bị đã chọn?" : "Đăng xuất các thiết bị khác?";
    const message = device
      ? `${device.deviceLabel || "Thiết bị không xác định"} sẽ cần đăng nhập lại. Bạn vẫn dùng được tài khoản trên thiết bị này.`
      : "Bạn vẫn dùng được tài khoản trên thiết bị này. Các thiết bị khác sẽ cần đăng nhập lại.";
    Alert.alert(title, message, [
      { text: "Hủy", style: "cancel" },
      {
        text: "Đăng xuất", style: "destructive", onPress: () => {
          if (submitting.current) return;
          submitting.current = true;
          revoke.mutate(device?.id ?? null);
        },
      },
    ]);
  }

  const sessions = query.data ?? [];
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={type.title}>Thiết bị đăng nhập</Text>
      {revoke.isError && <Notice>{userMessage(revoke.error, "Không đăng xuất được thiết bị. Vui lòng thử lại.")}</Notice>}
      {revoke.isSuccess && <Notice success>{`Đã đăng xuất ${revoke.data} thiết bị.`}</Notice>}
      {query.isPending ? (
        <Loading label="Đang tải danh sách thiết bị" />
      ) : query.isError ? (
        <>
          <Notice>{userMessage(query.error, "Không tải được danh sách thiết bị. Vui lòng thử lại.")}</Notice>
          <Action label="Thử lại" busy={query.isFetching} disabled={blocked} onPress={() => { void query.refetch(); }} />
        </>
      ) : !sessions.length ? (
        <Text style={type.body}>Chưa có thiết bị nào đang đăng nhập.</Text>
      ) : (
        <>
          {sessions.some(row => !row.current) && (
            <Action label="Đăng xuất các thiết bị khác" onPress={() => confirm(null)}
              busy={revoke.isPending && revoke.variables === null} disabled={blocked} />
          )}
          <View style={styles.list}>
            {sessions.map(device => (
              <Device key={device.id} device={device} disabled={blocked}
                busy={revoke.isPending && revoke.variables === device.id} onLogout={() => confirm(device)} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  list: {
    gap: 1, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg,
    backgroundColor: color.border, overflow: "hidden",
  },
  device: { backgroundColor: color.surface, padding: space.lg, gap: space.lg },
  identity: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  icon: {
    alignItems: "center", justifyContent: "center", backgroundColor: color.subtle,
    borderRadius: radius.md, width: 44, height: 44,
  },
  name: { flex: 1, gap: space.xs },
  badge: {
    alignItems: "center", alignSelf: "flex-start", flexDirection: "row",
    gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm,
    backgroundColor: color.successBg, borderRadius: radius.lg,
  },
  current: { color: color.success, flexShrink: 1 },
  dates: { flexDirection: "row", flexWrap: "wrap", gap: space.md, justifyContent: "space-between" },
  time: { color: color.text },
});
