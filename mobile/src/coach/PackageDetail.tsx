import type { CoachPackage } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { packageEnd, usedSessions } from "../account/packageCards";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice, Page } from "../ui/controls";
import { vietnamDateKey } from "../ui/dates";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { displayDay } from "../workouts/labels";
import { WorkoutTag } from "../workouts/WorkoutTag";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { packageLabel, placeLabel } from "./packageLabels";
import { PackageRows } from "./PackageRows";

const tags = {
  pending: { label: "Chờ xác nhận", tone: "fail" }, active: { label: "Đang tập", tone: "pass" },
  finished: { label: "Đã kết thúc", tone: "draft" }, cancelled: { label: "Đã hủy", tone: "draft" },
} as const;

function progress(item: CoachPackage) {
  const used = usedSessions(item);
  if (item.state === "active") return used && { percent: used.percent, label: used.label + ", còn " + item.sessions + " buổi" };
  const done = item.state === "finished" && item.sessions === 0 && item.totalSessions;
  return done ? { percent: 100, label: packageEnd(item).replace("Tập đủ", "Tập đủ " + done + " buổi") } : undefined;
}

function Body({ item, edit, renew, openClient }: { item: CoachPackage; edit: () => void; renew: () => void; openClient: (client: SelectedClient) => void }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { client, state, name } = item;
  const meter = progress(item);
  const editable = state === "pending" || state === "active";
  return (
    <>
      <View style={[styles.top, width / fontScale < 320 && { flexDirection: "column", alignItems: "flex-start" }]}>
        <Avatar name={name || "Khách"} size={72} />
        <View style={styles.name}>
          <Text accessibilityRole="header" style={type.title}>{name || "Khách chưa có tên"}</Text>
          <Text style={[type.body, { color: c.secondary }]}>{packageLabel(item.package)}</Text>
        </View>
        <WorkoutTag {...tags[state]} />
      </View>
      {meter && (
        <View style={{ gap: 8 }}>
          <Meter {...meter} />
          <Text style={[type.body, { color: c.secondary }]}>{meter.label}</Text>
        </View>
      )}
      {!meter && !editable && <Text style={[type.body, { color: c.secondary }]}>{packageEnd(item)}</Text>}
      <PackageRows rows={[
        ["Số buổi", !meter && item.totalSessions !== null ? String(item.totalSessions) : ""],
        ["Nơi tập", placeLabel(item.gym)], ["Giờ tập", item.schedule], ["Email", item.email], ["Số điện thoại", item.phone],
        ["Ghi chú", item.note], ["Ngày tạo", displayDay(vietnamDateKey(new Date(item.createdAt)))],
      ]} />
      {editable ? (
        <View style={{ gap: 12 }}>
          {state === "pending" && <Text style={type.small}>HT Coaching đang kiểm tra. Khi gói được kích hoạt, khách nhận email báo lịch tập.</Text>}
          <Action big tone="primary" label="Sửa thông tin" onPress={edit} />
          {client && <Action big label="Mở hồ sơ khách" onPress={() => openClient(client)} />}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Action big tone="primary" label="Tạo gói mới cho khách" icon={<Plus size={20} color={c.onPrimary} />} onPress={renew} />
          <Text style={type.small}>Tên, email, nơi tập và giờ tập được điền sẵn. Bạn chỉ chọn gói và số buổi.</Text>
        </View>
      )}
    </>
  );
}

export function PackageDetail({ id, message, back, open, openClient }: {
  id: string; message?: string; back: () => void; open: (item: CoachPackage, again: boolean) => void; openClient: (client: SelectedClient) => void;
}) {
  const { session: { coachPackages } } = useMember();
  const query = useClientRead(["packages", id], () => coachPackages.read(id));
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Gói tập" backLabel="Gói tập của khách" onBack={back} />
      <Sheet one flat style={{ gap: 22 }}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải gói tập…">
          {item => <Body item={item} edit={() => open(item, false)} renew={() => open(item, true)} openClient={openClient} />}
        </QueryContent>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 4 },
});
