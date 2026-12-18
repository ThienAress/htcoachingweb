import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { useInbox } from "../src/notifications/NotificationBell";
import { Preferences } from "../src/notifications/Preferences";
import { type } from "../src/theme";
import { Action, Page, Notice } from "../src/ui/controls";
import { dateTime } from "../src/ui/dates";
import { layout, Pager, QueryContent } from "../src/ui/QueryContent";

const labels = new Map(Object.entries({
  energy: "Năng lượng", hunger: "Cảm giác đói", stress: "Căng thẳng", soreness: "Đau mỏi",
  pain: "Mức đau", weightKg: "Cân nặng", waistCm: "Vòng eo", hipCm: "Vòng hông",
  abdomenCm: "Vòng bụng", bodyFatPercent: "Tỷ lệ mỡ cơ thể", skeletalMusclePercent: "Tỷ lệ cơ xương",
}));

function Inbox() {
  const { profile, session } = useMember();
  const [status, setStatus] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const query = useInbox(status, page);
  const pagination = query.data?.pagination;
  const count = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.limit)) : undefined;
  const sending = useRef(false);
  const mutation = useMutation({
    mutationFn: async (id: string | null) => {
      if (id === null) await session.customer.readAll();
      else await session.customer.read(id);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["notifications", profile.id] }),
    onSettled: () => { sending.current = false; },
  });
  const busy = mutation.isPending;
  const mark = (id: string | null) => {
    if (sending.current || busy) return;
    sending.current = true;
    mutation.mutate(id);
  };

  // Khi đọc mục cuối cùng của trang, lùi về trang chưa đọc còn dữ liệu.
  if (count && page > count) setPage(count);

  return (
    <>
      <View style={layout.row}>
        {(["all", "unread"] as const).map(value => (
          <View style={layout.fill} key={value}>
            <Action label={value === "all" ? "Tất cả" : "Chưa đọc"} disabled={busy}
              tone={value === status ? "primary" : "secondary"} onPress={() => {
                setStatus(value);
                setPage(1);
                mutation.reset();
              }} />
          </View>
        ))}
      </View>
      <QueryContent query={query} loading="Đang tải thông báo…">
        {data => (
          <>
            <View style={layout.row}>
              <Text style={type.label} accessibilityLiveRegion="polite">{data.unreadCount} chưa đọc</Text>
              <Action label="Đọc tất cả" disabled={!data.unreadCount || busy}
                busy={busy && mutation.variables === null} onPress={() => mark(null)} />
            </View>
            {mutation.isError && <Notice>{userMessage(mutation.error)}</Notice>}
            {!data.items.length && <Text style={type.body}>Không có thông báo trong mục này.</Text>}
            <View style={layout.stack}>
              {data.items.map(item => {
                const missing = [...new Set(item.missingFields)].map(key => labels.get(key)).filter(Boolean);
                return (
                  <View key={item.id} style={layout.card}>
                    <Text style={type.caption}>{dateTime.format(new Date(item.createdAt))}</Text>
                    <Text style={item.readAt ? type.body : type.heading}>{item.title}</Text>
                    {missing.length > 0 && <Text style={type.small}>Chưa nhập: {missing.join(", ")}</Text>}
                    {item.readAt ? <Text style={type.caption}>Đã đọc</Text> : (
                      <Action label="Đánh dấu đã đọc" accessibilityLabel={"Đánh dấu đã đọc, " + item.title}
                        disabled={busy} busy={busy && mutation.variables === item.id} onPress={() => mark(item.id)} />
                    )}
                  </View>
                );
              })}
            </View>
            <Pager page={page} count={count ?? 1} disabled={busy} onPage={setPage} />
          </>
        )}
      </QueryContent>
    </>
  );
}

export default function Notifications() {
  const [settings, setSettings] = useState(false);
  const { profile } = useMember();
  const client = useQueryClient();
  function back() {
    if (settings) setSettings(false);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <Page tab onRefresh={settings ? undefined : () => {
      void client.invalidateQueries({ queryKey: ["notifications", profile.id] });
    }}>
      <View style={layout.row}>
        <Text style={[type.screen, layout.fill]} accessibilityRole="header">
          {settings ? "Cài đặt thông báo" : "Thông báo"}
        </Text>
        <Action label="Quay lại" onPress={back} />
      </View>
      {settings ? <Preferences /> : (
        <>
          <Action label="Cài đặt thông báo" onPress={() => setSettings(true)} />
          <Inbox />
        </>
      )}
    </Page>
  );
}
