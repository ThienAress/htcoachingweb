import type { AssistantSummary } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useRef, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { type, useTheme } from "../theme";
import { ReadStatus } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";

// Máy chủ trả tối đa chừng này cuộc mới nhất, nên danh sách đầy có thể còn cuộc cũ hơn.
const full = 30;
const lost = " trên app và web, không lấy lại được. Trí nhớ AI vẫn giữ nguyên.";

type Props = {
  choose: (id?: string) => void; back: () => void; memory: () => void; privacy: () => void;
  /** Không có mã là đã xóa tất cả. */
  removed: (id?: string) => void;
};

export function History({ choose, back, memory, privacy, removed }: Props) {
  const c = useTheme();
  const { session: { assistant }, profile } = useMember();
  const offline = useOffline();
  const client = useQueryClient();
  const queryKey = ["assistant-history", profile.id];
  const history = useQuery({ queryKey, queryFn: assistant.list, networkMode: "always" });
  const [target, setTarget] = useState<AssistantSummary | "all">();
  // Nút chỉ khóa sau khi màn vẽ lại, nên bấm nhanh hai lần phải chặn ngay tại đây.
  const sending = useRef(false);
  const erase = useMutation({
    mutationFn: async (item: AssistantSummary | "all") => {
      try {
        await (item === "all" ? assistant.clear() : assistant.remove(item.id));
      } catch (error) {
        // Đã xóa trên web hoặc phản hồi lần trước bị mất: kết quả khách cần đã có.
        if (item === "all" || !(error instanceof ApiError) || error.status !== 404) throw error;
      }
    },
    networkMode: "always", retry: false,
    // Lần đọc đang dở có thể về sau và đưa cuộc vừa xóa trở lại danh sách.
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: (_, item) => {
      const before = client.getQueryData<AssistantSummary[]>(queryKey) ?? [];
      client.setQueryData(queryKey, item === "all" ? [] : before.filter(({ id }) => id !== item.id));
      if (item !== "all" && before.length >= full) void client.invalidateQueries({ queryKey });
      setTarget(undefined);
      removed(item === "all" ? undefined : item.id);
      if (item !== "all") AccessibilityInfo.announceForAccessibility("Đã xóa cuộc trò chuyện.");
    },
    onSettled: () => { sending.current = false; },
  });
  const items = history.data ?? [];
  const ask = (item: AssistantSummary | "all") => {
    erase.reset();
    setTarget(item);
  };

  return (
    <Page tab refreshing={history.isRefetching} onRefresh={() => { void history.refetch(); }}>
      <Header title="Lịch sử trò chuyện" onBack={back} style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <Action label="Cuộc trò chuyện mới" tone="primary" onPress={() => choose()} />
      <Sheet flat style={{ padding: 0 }}>
        <ListRow title="Trí nhớ AI" hint="Chọn điều trợ lý được nhớ về bạn" onPress={memory} />
        <ListRow divider title="Quyền riêng tư" hint="Dữ liệu gửi cho AI và lựa chọn đồng ý" onPress={privacy} />
      </Sheet>
      <ReadStatus part query={history} loading="Đang tải lịch sử…" />
      {erase.isSuccess && erase.variables === "all" && <Notice success>Đã xóa tất cả cuộc trò chuyện.</Notice>}
      {history.isSuccess && items.length === 0 && <Text style={type.body}>Bạn chưa có cuộc trò chuyện nào.</Text>}
      {items.map(item => (
        <View key={item.id} style={[styles.card, { backgroundColor: c.surface }]}>
          <Pressable style={styles.open} accessibilityRole="button"
            accessibilityLabel={"Mở cuộc trò chuyện " + item.title} onPress={() => choose(item.id)}>
            <Text style={type.heading}>{item.title}</Text>
            <Text style={type.small}>{shortDate.format(new Date(item.updatedAt))}</Text>
          </Pressable>
          <IconButton label={"Xóa cuộc trò chuyện " + item.title} disabled={offline} onPress={() => ask(item)}
            style={{ backgroundColor: "transparent" }}>
            <Trash2 size={20} color={c.secondary} />
          </IconButton>
        </View>
      ))}
      {items.length > 0 && (
        <>
          <Text style={[type.small, { color: c.secondary }]}>Cuộc trò chuyện tự xóa sau 30 ngày không nhắn thêm.</Text>
          {offline && !history.error && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để xóa cuộc trò chuyện.</Notice>}
        </>
      )}
      {items.length > 1 && (
        <Action label="Xóa tất cả cuộc trò chuyện" tone="danger" disabled={offline}
          icon={<Trash2 size={20} color={offline ? c.secondary : c.danger} />} onPress={() => ask("all")} />
      )}
      {!!target && (
        <ConfirmSheet danger title={target === "all" ? "Xóa tất cả cuộc trò chuyện?" : "Xóa cuộc trò chuyện này?"}
          confirm={target === "all" ? "Xóa tất cả" : "Xóa"} cancel="Giữ lại" close={() => { if (!sending.current) setTarget(undefined); }}
          error={erase.error ? userMessage(erase.error) : undefined} busy={erase.isPending} disabled={offline}
          onConfirm={() => {
            if (sending.current) return;
            sending.current = true;
            erase.mutate(target);
          }}>
          {target !== "all" && <Text style={[type.label, { color: c.text }]}>{target.title}</Text>}
          <Text style={[type.body, { color: c.secondary }]}>
            {(target !== "all" ? "Nội dung sẽ mất" : items.length < full ? "Cả " + items.length + " cuộc trò chuyện sẽ mất"
              : "Mọi cuộc trò chuyện, kể cả cuộc cũ không hiện ở đây, sẽ mất") + lost}
          </Text>
        </ConfirmSheet>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 76, borderRadius: 20,
    paddingVertical: 6, paddingRight: 6, paddingLeft: 16 },
  open: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 8 },
});
