import type { CheckinOption, CoachCheckin } from "@htcoaching/contracts";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { fullDate } from "../ui/dates";
import { layout, QueryContent } from "../ui/QueryContent";
import { useVietnamToday } from "../ui/useVietnamToday";
import { CheckinForm } from "./CheckinForm";
import { CheckinRow } from "./CheckinRow";
import { useCheckinQuery, useReceipt } from "./queries";

export function CheckinOrders() {
  const { profile, session: { checkins } } = useMember();
  const today = useVietnamToday();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<CheckinOption | CoachCheckin>();
  const [edited, setEdited] = useState(false);
  const { receipt } = useReceipt();
  const query = useCheckinQuery(["options", today, search], () => checkins.options(search));
  useEffect(() => {
    const timeout = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(timeout);
  }, [input]);

  return (
    <Page key={receipt?.id} tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <View>
        <Text style={type.screen} accessibilityRole="header">Check-in</Text>
        <Text style={type.small}>{fullDate.format(new Date(today + "T12:00:00+07:00"))} · {profile.name}</Text>
      </View>
      {receipt && (
        <View style={layout.stack}>
          <Notice success>{edited ? "Đã lưu thay đổi check-in của " + receipt.name
            : "Đã check-in cho " + receipt.name + " · còn " + receipt.remainingSessions + " buổi"}</Notice>
          <Action label="Sửa" onPress={() => setTarget(receipt)} />
        </View>
      )}
      <View style={layout.stack}>
        <Field label="Tìm khách theo tên hoặc email" value={input} maxLength={50} autoCorrect={false}
          onChangeText={setInput} onSubmitEditing={() => setSearch(input.trim())} returnKeyType="search" />
        {input ? <Action label="Xóa ô tìm" onPress={() => { setInput(""); setSearch(""); }} /> : null}
      </View>
      {input.trim() !== search ? <Loading label="Đang tìm khách…" /> : (
        <QueryContent query={query} loading="Đang tải gói tập…">
          {orders => orders.length ? (
            <View style={layout.stack}>
              {orders.map(order => {
                const description = order.package + " · còn " + order.sessions + " buổi";
                const status = order.checkedInTodayAt ? "checked" : "new";
                const suffix = order.checkedInTodayAt ? ", đã check-in hôm nay" : "";
                return (
                  <CheckinRow key={order.id} name={order.name} description={description}
                    label={"Check-in cho " + order.name + ", " + description + suffix}
                    disabled={query.isFetching} status={status} onPress={() => setTarget(order)} />
                );
              })}
              {orders.length === 30 && <Text style={type.small}>Nhập tên hoặc email để tìm thêm gói tập.</Text>}
            </View>
          ) : (
            <View style={layout.card}>
              <Text style={type.heading}>{search ? "Không tìm thấy khách nào." : "Chưa có khách để check-in"}</Text>
              <Text style={type.body}>Khách có gói đã được xác nhận và còn buổi sẽ hiện ở đây.</Text>
            </View>
          )}
        </QueryContent>
      )}
      {target && <CheckinForm target={target} onCancel={() => setTarget(undefined)}
        onSaved={() => { setEdited("time" in target); setTarget(undefined); }} />}
    </Page>
  );
}
