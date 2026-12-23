import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DeviceSession } from "@htcoaching/contracts";
import Monitor from "lucide-react-native/icons/monitor";
import Smartphone from "lucide-react-native/icons/smartphone";
import { useRef } from "react";
import { AccessibilityInfo, Alert, StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import type { Session } from "../auth/session";
import { type, useTheme } from "../theme";
import { Action, Loading, Notice } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

const platform = { web: "Trình duyệt web", ios: "Ứng dụng iPhone", android: "Ứng dụng Android" };

type Reader = Pick<Session, "listDevices">;
type Props = {
  accountId: string;
  session: Reader & Pick<Session, "revokeDevice">;
  disabled?: boolean;
};

const devicesKey = (accountId: string) => ["devices", accountId];

export function useDevices(accountId: string, session: Reader) {
  return useQuery({ queryKey: devicesKey(accountId), queryFn: () => session.listDevices(), retry: false, staleTime: 20_000 });
}

type DeviceProps = {
  device: DeviceSession;
  disabled: boolean;
  divider: boolean;
  busy: boolean;
  onLogout: () => void;
};

function Device({ device, disabled, busy, divider, onLogout }: DeviceProps) {
  const c = useTheme();
  const Icon = device.clientType === "web" ? Monitor : Smartphone;
  const label = device.deviceLabel || "Thiết bị không xác định";
  const signedIn = dateTime.format(new Date(device.createdAt));
  return (
    <View style={[styles.device, divider && { borderTopWidth: 1, borderColor: c.border }]}>
      <View style={[styles.icon, { backgroundColor: device.current ? c.tint : c.muted }]}>
        <Icon color={device.current ? c.primary : c.secondary} size={22} />
      </View>
      <View style={styles.name}>
        <View style={styles.line}>
          <Text style={[type.label, styles.label]}>{label}</Text>
          {device.current && (
            <Text style={[type.caption, styles.badge, { color: c.success, backgroundColor: c.successBg }]}>Thiết bị này</Text>
          )}
        </View>
        <Text style={type.small}>{platform[device.clientType]}</Text>
        <Text style={type.small}>Dùng gần nhất {dateTime.format(new Date(device.lastUsedAt))}</Text>
        <Text style={type.small}>Đăng nhập lúc {signedIn}</Text>
        {!device.current && (
          <Action small label="Đăng xuất" accessibilityLabel={`Đăng xuất ${label}, đăng nhập lúc ${signedIn}`}
            style={styles.logout} disabled={disabled} busy={busy} onPress={onLogout} />
        )}
      </View>
    </View>
  );
}

export function Devices({ accountId, session, disabled = false }: Props) {
  const queryClient = useQueryClient();
  const query = useDevices(accountId, session);
  const submitting = useRef(false);
  const revoke = useMutation({
    mutationFn: (id: string | null) => session.revokeDevice(id),
    retry: false,
    onSuccess: async count => {
      await queryClient.invalidateQueries({ queryKey: devicesKey(accountId), exact: true });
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
    <>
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
          <Sheet>
            {sessions.map((device, index) => (
              <Device key={device.id} device={device} disabled={blocked} divider={index > 0}
                busy={revoke.isPending && revoke.variables === device.id} onLogout={() => confirm(device)} />
            ))}
          </Sheet>
          {sessions.some(row => !row.current) && (
            <Action label="Đăng xuất các thiết bị khác" tone="danger" onPress={() => confirm(null)}
              busy={revoke.isPending && revoke.variables === null} disabled={blocked} />
          )}
          <Text style={type.small}>Thấy thiết bị lạ? Hãy đăng xuất thiết bị đó rồi đổi mật khẩu tài khoản Google hoặc Apple của bạn.</Text>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  device: { flexDirection: "row", gap: 14, paddingVertical: 16, marginHorizontal: 16 },
  icon: { alignItems: "center", justifyContent: "center", borderRadius: 22, width: 44, height: 44 },
  name: { flex: 1 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 },
  label: { flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden" },
  logout: { alignSelf: "flex-start", marginTop: 10 },
});
