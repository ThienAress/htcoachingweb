import type { CheckinOption, CoachCheckin } from "@htcoaching/contracts";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Loading, Page } from "../ui/controls";
import { dayTitle } from "../ui/dates";
import { Input } from "../ui/Inputs";
import { useContentBottom } from "../ui/insets";
import { QueryContent } from "../ui/QueryContent";
import { Header, IconButton, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { CheckinForm } from "./CheckinForm";
import { CheckinReceipt } from "./CheckinReceipt";
import { CheckinRow } from "./CheckinRow";
import { useCheckinQuery, useReceipt } from "./queries";

function Orders({ orders, search, busy, open }: {
  orders: CheckinOption[]; search: string; busy: boolean; open: (order: CheckinOption) => void;
}) {
  if (!orders.length) {
    return (
      <Sheet style={styles.empty}>
        <Text style={type.heading}>{search ? "Không tìm thấy khách nào." : "Chưa có khách để check-in"}</Text>
        <Text style={type.body}>Khách có gói đã được xác nhận và còn buổi sẽ hiện ở đây.</Text>
      </Sheet>
    );
  }
  const waiting = orders.filter(order => !order.checkedInTodayAt);
  const done = orders.filter(order => order.checkedInTodayAt);
  return (
    <>
      <View style={styles.title}>
        <Text style={type.heading} accessibilityRole="header">{search ? "Kết quả tìm" : "Khách còn buổi"}</Text>
        <Text style={type.small}>Đã check-in {done.length}</Text>
      </View>
      <Sheet>
        {[...waiting, ...done].map((order, index) => (
          <CheckinRow key={order.id} order={order} divider={index > 0} disabled={busy} onPress={() => open(order)} />
        ))}
      </Sheet>
      {orders.length === 30 && <Text style={type.small}>Nhập tên hoặc email để tìm thêm gói tập.</Text>}
    </>
  );
}

export function CheckinOrders() {
  const c = useTheme();
  const { session: { checkins } } = useMember();
  const today = useVietnamToday();
  const bottom = useContentBottom();
  const { width, fontScale } = useWindowDimensions();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<CheckinOption | CoachCheckin>();
  const [edited, setEdited] = useState(false);
  const { receipt, replace } = useReceipt();
  const query = useCheckinQuery(["options", today, search], () => checkins.options(search));
  useEffect(() => {
    const timeout = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(timeout);
  }, [input]);

  return (
    <View style={{ flex: 1 }}>
      <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}
        contentStyle={receipt && { paddingBottom: bottom + 84 }}>
        <Header title="Check-in" back={false} style={styles.header} />
        <Text style={[type.small, styles.date]}>{dayTitle.format(new Date(today + "T12:00:00+07:00"))}</Text>
        <View style={styles.body}>
          <Input hideLabel label="Tìm khách theo tên hoặc email" value={input}
            placeholder={width / fontScale < 300 ? "Tên hoặc email" : "Tìm khách theo tên, email"}
            maxLength={50} autoCorrect={false} autoCapitalize="none" returnKeyType="search" onChangeText={setInput}
            onSubmitEditing={() => setSearch(input.trim())} leading={<Search size={20} color={c.secondary} />}
            boxStyle={input ? { paddingRight: 4 } : undefined}
            trailing={input ? (
              <IconButton label="Xóa ô tìm" onPress={() => { setInput(""); setSearch(""); }}><X size={20} color={c.text} /></IconButton>
            ) : undefined} />
          {input.trim() !== search ? <Loading label="Đang tìm khách…" /> : (
            <QueryContent query={query} loading="Đang tải gói tập…">
              {orders => <Orders orders={orders} search={search} busy={query.isFetching} open={setTarget} />}
            </QueryContent>
          )}
        </View>
      </Page>
      {receipt && <CheckinReceipt receipt={receipt} edited={edited} onEdit={() => setTarget(receipt)}
        onClose={() => replace(receipt.id, null)} />}
      {target && <CheckinForm target={target} onCancel={() => setTarget(undefined)}
        onSaved={() => { setEdited("time" in target); setTarget(undefined); }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: 0 },
  date: { paddingHorizontal: 20, paddingBottom: 12 },
  body: { gap: 16, paddingHorizontal: 16 },
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  empty: { gap: 6, padding: 18 },
});
