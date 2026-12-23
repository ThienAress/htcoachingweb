import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { useClientRead } from "../coach/clientQueries";
import { useCheckinQuery } from "../coach/queries";
import { font, type, useTheme } from "../theme";
import { vietnamDateKey } from "../ui/dates";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";

function Figure({ value, label }: { value?: number; label: string }) {
  const c = useTheme();
  return (
    <View style={styles.figure} accessible accessibilityLabel={value === undefined ? "Chưa có số " + label : value + " " + label}>
      <Text style={[styles.value, { color: c.white }]}>{value ?? "–"}</Text>
      <Text style={[type.body, { color: c.silver }]}>{label}</Text>
    </View>
  );
}

function Clients() {
  const { session } = useMember();
  return <Figure label="khách đang dạy" value={useClientRead(["list"], session.coachClients.list).data?.length} />;
}

function Checkins() {
  const { session } = useMember();
  const today = useVietnamToday();
  const query = useCheckinQuery(["today", today], () => session.checkins.history({ page: 1, limit: 50 }));
  return (
    <Figure label="check-in hôm nay"
      value={query.data?.items.filter(item => vietnamDateKey(new Date(item.time)) === today).length} />
  );
}

/** Hai con số trong ngày của HLV, chỉ hiện phần đã bật cho tài khoản. */
export function CoachCard() {
  const c = useTheme();
  const { clientsEnabled, checkinEnabled } = useMember();
  if (!clientsEnabled && !checkinEnabled) return null;
  return (
    <View style={[styles.card, { backgroundColor: c.panel }]}>
      {clientsEnabled && <Clients />}
      {clientsEnabled && checkinEnabled && <View style={{ width: 1, backgroundColor: c.ink3 }} />}
      {checkinEnabled && <Checkins />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 20, borderRadius: 22, paddingVertical: 18, paddingHorizontal: 20 },
  figure: { flex: 1 },
  value: { fontFamily: font.display, fontSize: 36, lineHeight: 46 },
});
