import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ticket from "lucide-react-native/icons/ticket";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ContractList, WaitingContracts } from "../contracts/myContracts";
import { type, useTheme } from "../theme";
import { ReadStatus, readable, sessionRead } from "../ui/Catalog";
import { Page } from "../ui/controls";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { useVietnamToday } from "../ui/useVietnamToday";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { packageCards, packageHint, type PackageCard } from "./packageCards";

function usePackages() {
  const { profile, mode, session: { customer } } = useMember();
  const today = useVietnamToday();
  const query = useQuery({ ...sessionRead, queryKey: ["packages", profile.id], queryFn: customer.packages, retry: false, staleTime: 20_000 });
  const data = readable(query);
  const coach = mode === "coach";
  // HLV và quản trị viên vào khu HLV bằng vai trò, không cần gói.
  return { query, coach, staff: coach && profile.role !== "user", cards: data && packageCards(data, coach, today) };
}

export function PackageRow({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const c = useTheme();
  const { cards, staff } = usePackages();
  const hint = !cards ? "Tình trạng và hạn dùng" : packageHint(cards) ?? (staff ? "Dùng khu HLV không cần gói" : "Chưa có gói đang dùng");
  return <ListRow title="Gói của tôi" hint={hint} divider disabled={disabled} leading={<Ticket size={24} color={c.secondary} />} onPress={onPress} />;
}

function Card({ card }: { card: PackageCard }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { title, hint, tag, used, rows = [], group } = card;
  return (
    <Sheet style={styles.card}>
      <View style={[styles.top, width / fontScale < 300 && { flexDirection: "column" }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.heading, { color: c.text }]}>{title}</Text>
          {!!hint && <Text style={[type.body, { color: c.secondary }]}>{hint}</Text>}
        </View>
        {tag && <WorkoutTag {...tag} />}
      </View>
      {used && (
        <View style={{ gap: 8 }}>
          <Meter label={used.label} percent={used.percent} />
          <Text style={type.small}>{used.label}</Text>
        </View>
      )}
      {rows.map(([label, value]) => (
        <View key={label} style={[styles.row, { borderColor: c.border }]}>
          <Text style={[type.body, { color: c.secondary }]}>{label}</Text>
          <Text style={type.label}>{value}</Text>
        </View>
      ))}
      {group === "waiting" && (
        <Text style={type.body}>HT Coaching đang kiểm tra. Khi xong, gói sẽ chuyển xuống mục Đang dùng.</Text>
      )}
    </Sheet>
  );
}

function Empty({ staff }: { staff: boolean }) {
  const c = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.icon, { backgroundColor: c.tint }]}><Ticket size={28} color={c.onTint} /></View>
      <Text accessibilityRole="header" style={type.title}>{staff ? "Bạn không cần gói HLV" : "Bạn chưa có gói nào"}</Text>
      <Text style={type.body}>
        {staff ? "Tài khoản của bạn dùng được khu HLV theo vai trò, không tính theo gói."
          : "Khi gói tập hoặc HT Fitness+ của bạn được kích hoạt, số buổi còn lại và hạn dùng sẽ hiện ở đây."}
      </Text>
    </View>
  );
}

const groups = [["waiting", "Đang chờ xác nhận"], ["active", "Đang dùng"], ["ended", "Đã kết thúc"]] as const;

/** Chỉ xem trạng thái gói và hợp đồng đã nhận. App không có cách mua hay gia hạn (ADR 0004). */
export function PackageList({ back }: { back: () => void }) {
  const cache = useQueryClient();
  const { profile, mode } = useMember();
  const { query, cards, staff } = usePackages();
  const customer = mode === "customer";
  const lonely = cards && !cards.some(({ group }) => group !== "ended") && (staff || !cards.length);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => {
      void query.refetch();
      if (customer) void cache.invalidateQueries({ queryKey: ["contracts", profile.id] });
    }}>
      <Header title="Gói của tôi" onBack={back} />
      <View style={styles.body}>
        {customer && <WaitingContracts />}
        <ReadStatus query={query} loading="Đang tải gói của bạn…" errorTitle="Chưa tải được gói" />
        {lonely && <Empty staff={staff} />}
        {groups.map(([group, title]) => {
          const items = cards?.filter(card => card.group === group);
          return !!items?.length && (
            <View key={group} style={{ gap: 12 }}>
              <Text accessibilityRole="header" style={type.title}>{title}</Text>
              {group !== "ended" ? items.map(card => <Card key={card.id} card={card} />) : (
                <Sheet>{items.map((card, index) => <ListRow key={card.id} title={card.title} hint={card.hint} divider={index > 0} />)}</Sheet>
              )}
            </View>
          );
        })}
        {customer && <ContractList />}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 28, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 },
  card: { gap: 12, padding: 18 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12, borderTopWidth: 1, paddingTop: 12 },
  empty: { gap: 12, paddingTop: 12 },
  icon: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
