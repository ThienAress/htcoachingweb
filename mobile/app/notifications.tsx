import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { useInbox } from "../src/notifications/NotificationBell";
import { Preferences } from "../src/notifications/Preferences";
import { font, type, useTheme } from "../src/theme";
import { Action, Page, Notice } from "../src/ui/controls";
import { hour, shiftDateKey, shortDate, vietnamDateKey } from "../src/ui/dates";
import { Chip } from "../src/ui/Inputs";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { useVietnamToday } from "../src/ui/useVietnamToday";
import { layout, Pager, QueryContent } from "../src/ui/QueryContent";

const labels = new Map(Object.entries({
  sleepHours: "Giấc ngủ", waterLiters: "Nước uống", steps: "Số bước",
  energy: "Năng lượng", hunger: "Cảm giác đói", stress: "Căng thẳng", soreness: "Đau mỏi",
  pain: "Mức đau", weightKg: "Cân nặng", waistCm: "Vòng eo", hipCm: "Vòng hông",
  abdomenCm: "Vòng bụng", bodyFatPercent: "Tỷ lệ mỡ cơ thể", skeletalMusclePercent: "Tỷ lệ cơ xương",
}));

function Inbox({ back }: { back: () => void }) {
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

  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 320;
  const today = useVietnamToday();
  const unread = query.data?.unreadCount;
  const readAll = (
    <Action label="Đọc tất cả" small tone="link" disabled={!unread || busy}
      style={{ paddingHorizontal: 16, marginRight: 4 }}
      busy={busy && mutation.variables === null} onPress={() => mark(null)} />
  );
  return (
    <>
      <Header title="Thông báo" onBack={back} actions={!compact && readAll} />
      <View style={styles.filters}>
        {(["all", "unread"] as const).map(value => {
          const text = value === "all" ? "Tất cả" : "Chưa đọc";
          return (
            <Chip key={value} accessibilityLabel={text} selected={status === value}
              label={value === "unread" && unread !== undefined ? text + ", " + unread : text}
              disabled={busy} onPress={() => {
                setStatus(value);
                setPage(1);
                mutation.reset();
              }} />
          );
        })}
        {compact && readAll}
      </View>
      {mutation.isError && <View style={styles.state}><Notice>{userMessage(mutation.error)}</Notice></View>}
      <View style={!query.isSuccess && styles.state}><QueryContent query={query} loading="Đang tải thông báo…">
        {data => {
          const items = [...data.items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
          const firstOld = items.findIndex(item => vietnamDateKey(new Date(item.createdAt)) < today);
          return (
            <>
              {!items.length && <Text style={[type.body, styles.empty]}>Không có thông báo trong mục này.</Text>}
              {items.map((item, index) => {
                const missing = [...new Set(item.missingFields)].map(key => labels.get(key)).filter(Boolean);
                const date = new Date(item.createdAt);
                const key = vietnamDateKey(date);
                const when = key === today ? "hôm nay" : key === shiftDateKey(today, -1) ? "hôm qua" : shortDate.format(date);
                const time = hour.format(date) + " " + when;
                const title = item.title;
                const content = (
                  <>
                    <View style={[styles.icon, { backgroundColor: item.readAt ? c.muted : c.tint }]}>
                      <ClipboardList size={22} color={item.readAt ? c.secondary : c.primary} />
                    </View>
                    <View style={layout.fill}>
                      <Text style={[type.label, { lineHeight: 23, fontFamily: item.readAt ? font.regular : font.semibold }]}>
                        {title}
                      </Text>
                      {missing.length > 0 && <Text style={[type.body, { color: c.secondary }]}>Chưa nhập: {missing.join(", ")}</Text>}
                      <Text style={[type.small, { marginTop: 2 }]}>{time}</Text>
                    </View>
                    {!item.readAt && <View style={[styles.dot, { backgroundColor: c.brand }]} />}
                  </>
                );
                return (
                  <View key={item.id}>
                    {index === firstOld && <Text accessibilityRole="header" style={[type.label, styles.earlier]}>Trước đó</Text>}
                    {item.readAt ? <View style={styles.item}>{content}</View> : (
                      <Pressable accessibilityRole="button" accessibilityLabel={"Đánh dấu đã đọc, " + title}
                        accessibilityHint={[missing.join(", "), time].filter(Boolean).join(". ")}
                        accessibilityState={{ disabled: busy, busy: busy && mutation.variables === item.id }}
                        disabled={busy} style={[styles.item, { backgroundColor: c.surface }]}
                        onPress={() => mark(item.id)}>{content}</Pressable>
                    )}
                  </View>
                );
              })}
              <Pager page={page} count={count ?? 1} disabled={busy} onPage={setPage} />
            </>
          );
        }}
      </QueryContent></View>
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
    <Page tab edge onRefresh={settings ? undefined : () => {
      void client.invalidateQueries({ queryKey: ["notifications", profile.id] });
    }}>
      {settings ? (
        <>
          <Header title="Cài đặt thông báo" onBack={back} />
          <Sheet one flat style={{ gap: 16 }}><Preferences /></Sheet>
        </>
      ) : (
        <>
          <Inbox back={back} />
          <View style={styles.empty}>
            <Action label="Cài đặt thông báo" onPress={() => setSettings(true)} />
          </View>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4, paddingHorizontal: 20, paddingBottom: 10 },
  earlier: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4, fontSize: 15 },
  item: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 16, paddingHorizontal: 20, gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 7 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  state: { gap: 12, paddingTop: 4, paddingHorizontal: 20, paddingBottom: 12 },
  empty: { padding: 20 },
});
