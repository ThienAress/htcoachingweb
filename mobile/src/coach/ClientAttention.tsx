import type { CoachClientAttention } from "@htcoaching/contracts";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { dayLabel } from "../progress/chart";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useClientRead } from "./clientQueries";
import { lostAccess } from "./mealAccess";

const labels: Record<CoachClientAttention["code"], string> = {
  pain_high: "Mức đau cần được chú ý", stress_high: "Căng thẳng ở mức cao", soreness_high: "Đau mỏi ở mức cao",
};
type Props = {
  clientId: string; dateKey: string; openDay: (dateKey: string) => void;
  /** Mục Sức khỏe nói rõ cả khi không có gì, các mục khác chỉ hiện khi cần. */
  always?: boolean;
};

/** Khung "Cần chú ý" của web: cảm nhận ở mức cao khách đã gửi trong bảy ngày tính tới ngày đang xem. */
export function ClientAttention({ clientId, dateKey, openDay, always }: Props) {
  const { session: { coachClients } } = useMember();
  const c = useTheme();
  const { data, error, isFetching, refetch } = useClientRead([clientId, "attention", dateKey], () => coachClients.attention(clientId, dateKey));
  if (error) return lostAccess(error) ? null : (
    <View style={styles.failed}>
      <Text style={[type.small, { color: c.secondary, flex: 1 }]}>Chưa tải được mục cần chú ý.</Text>
      <Action small label="Tải lại" accessibilityLabel="Tải lại mục cần chú ý" busy={isFetching} onPress={() => { void refetch(); }} />
    </View>
  );
  if (!data?.length) return !data || !always ? null : (
    <Text style={[type.small, { color: c.secondary }]}>Không có mục cần ưu tiên trong bảy ngày qua.</Text>
  );
  return (
    <Sheet style={{ backgroundColor: c.warningBg, paddingTop: 12 }}>
      <View style={styles.title}>
        <TriangleAlert size={20} color={c.warning} />
        <Text style={[type.heading, { color: c.text, flex: 1 }]} accessibilityRole="header">Cần chú ý</Text>
      </View>
      {(Object.keys(labels) as CoachClientAttention["code"][]).flatMap(code => data.filter(item => item.code === code)).map((item, index) => (
        <ListRow key={item.code} divider={index > 0} title={labels[item.code]}
          hint={(item.count > 1 ? item.count + " ngày trong bảy ngày qua, gần nhất " : "Ngày ") + dayLabel(item.dateKey)}
          label={labels[item.code] + ", mở nhật ký ngày " + dayLabel(item.dateKey)} onPress={() => openDay(item.dateKey)} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  failed: { flexDirection: "row", alignItems: "center", gap: 12 },
});
