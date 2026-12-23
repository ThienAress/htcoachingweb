import type { Training } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { type } from "../src/theme";
import { Action, Page } from "../src/ui/controls";
import { dateTime } from "../src/ui/dates";
import { layout, Pager, QueryContent } from "../src/ui/QueryContent";
import { Text } from "../src/ui/Text";

const pageSize = 5;
const sessionsLabel = (count: number | null) => count === null ? "—" : count + " buổi";

function History({ data }: { data: Training }) {
  const [current, setCurrent] = useState(1);
  const count = Math.max(1, Math.ceil(data.checkins.length / pageSize));
  const page = Math.min(current, count);
  const start = (page - 1) * pageSize;

  return (
    <>
      <Text style={layout.accent}>Tổng lượt check-in: {data.total}</Text>
      <View style={layout.stack}>
        <Text style={type.title} accessibilityRole="header">Gói tập của tôi</Text>
        {data.packages.length === 0 && <Text style={type.body}>Chưa có gói tập nào.</Text>}
        {data.packages.map((item, index) => (
          <View style={layout.card} key={index}>
            <Text style={type.heading}>{item.package}</Text>
            <View style={layout.row}>
              <Text style={type.small}>Tổng buổi: {sessionsLabel(item.totalSessions)}</Text>
              <Text style={layout.accent}>Còn lại: {sessionsLabel(item.sessions)}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={layout.stack}>
        <Text style={type.heading} accessibilityRole="header">LỊCH SỬ CHECK-IN</Text>
        {data.total > data.checkins.length && (
          <Text style={type.small}>Hiển thị {data.checkins.length} buổi gần nhất.</Text>
        )}
        {data.checkins.length === 0 && <Text style={type.body}>Chưa có lịch sử tập luyện.</Text>}
        {data.checkins.slice(start, start + pageSize).map((item, index) => (
          <View style={layout.card} key={start + index}>
            <Text style={type.caption}>{dateTime.format(new Date(item.time))}</Text>
            <Text style={type.heading}>{item.package}</Text>
            <Text style={type.body}>Nhóm cơ: {item.muscle || "—"}</Text>
            <Text style={type.body}>Ghi chú: {item.note || "—"}</Text>
            <Text style={type.label}>Còn lại: {sessionsLabel(item.remainingSessions)}</Text>
          </View>
        ))}
        <Pager page={page} count={count} onPage={setCurrent} />
      </View>
    </>
  );
}

export default function TrainingScreen() {
  const { profile, session } = useMember();
  const query = useQuery({
    queryKey: ["training", profile.id],
    queryFn: () => session.customer.training(),
  });

  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <View style={layout.stack}>
        <Text style={type.screen} accessibilityRole="header">Tập luyện</Text>
        <Text style={type.label}>Họ tên: {profile.name}</Text>
        <Text style={type.small}>Xem lịch tập và hướng dẫn bài tập chi tiết.</Text>
        <Action label="Lịch tập và đặt lịch" tone="primary" onPress={() => router.push("/training-schedule")} />
        <View style={layout.row}>
          <Action label="Giáo án của tôi" onPress={() => router.push("/workout-plans")} />
          <Action label="Thư viện bài tập" onPress={() => router.push("/exercises")} />
        </View>
      </View>
      <QueryContent query={query} loading="Đang tải lịch sử tập luyện…">
        {data => <History data={data} />}
      </QueryContent>
    </Page>
  );
}
