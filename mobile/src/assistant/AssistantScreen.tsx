import type { AssistantCapabilities, AssistantCard, AssistantConversation } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMember } from "../auth/AuthGate";
import { color, radius, size, space, type } from "../theme";
import { ReadStatus } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { TrackingHeader } from "../ui/Tracking";
import { useOffline } from "../ui/useOffline";
import { useAssistant } from "./useAssistant";

type Message = AssistantConversation["messages"][number];
type Costs = Extract<AssistantCapabilities, { enabled: true }>;
const noNetwork = "Đang mất mạng. Hãy kết nối lại để trò chuyện.";

function Card({ card }: { card: AssistantCard }) {
  if (card.kind === "text") {
    return <Text style={type.body}>{card.rows.map(row => row.label + " " + row.detail).join("\n")}</Text>;
  }
  return (
    <View style={layout.stack}>
      <Text style={layout.accent} accessibilityRole="header">{card.title}</Text>
      {card.rows.map(({ label, detail }, index) => (
        <View key={index} style={styles.cardRow}>
          <Text style={type.label}>{label}</Text>
          {!!detail && <Text style={type.body}>{detail}</Text>}
        </View>
      ))}
      {card.kind === "tdeeForm" && (
        <Action label="Mở máy tính năng lượng" onPress={() => router.push("/tdee")} />
      )}
    </View>
  );
}

type ReportActions = Pick<ReturnType<typeof useAssistant>, "report" | "reporting" | "reportError" | "busy">;

function Bubble({ message, actions, offline }: { message: Message; actions: ReportActions; offline: boolean }) {
  const mine = message.role === "user";
  const { messageId } = message;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.answer]}>
      <Text style={type.caption}>{mine ? "Bạn" : "HT Assistant"}</Text>
      {!!message.text && <Text selectable style={[type.body, styles.text]}>{message.text}</Text>}
      {message.card && <Card card={message.card} />}
      {!mine && messageId && (
        message.reported ? <Text style={type.small}>Đã báo cáo nội dung.</Text> : (
          <>
            {actions.reportError === messageId && <Notice>Chưa gửi được báo cáo. Hãy thử lại.</Notice>}
            <Action
              label={actions.reporting === messageId ? "Đang báo cáo…" : "Báo cáo nội dung không phù hợp"}
              disabled={offline || actions.busy || !!actions.reporting}
              onPress={() => { void actions.report(messageId); }}
            />
          </>
        )
      )}
    </View>
  );
}

function History({ choose }: { choose: (id?: string) => void }) {
  const { session, profile } = useMember();
  const history = useQuery({
    queryKey: ["assistant-history", profile.id], queryFn: session.assistant.list, networkMode: "always",
  });
  return (
    <Page tab refreshing={history.isRefetching} onRefresh={() => { void history.refetch(); }}>
      <TrackingHeader title="Lịch sử trò chuyện" />
      <Action label="Cuộc trò chuyện mới" tone="primary" onPress={() => choose()} />
      <ReadStatus query={history} loading="Đang tải lịch sử…" />
      {history.isSuccess && history.data.length === 0 && <Text style={type.body}>Bạn chưa có cuộc trò chuyện nào.</Text>}
      {history.isSuccess && history.data.map(item => (
        <Pressable key={item.id} style={layout.card} accessibilityRole="button"
          accessibilityLabel={"Mở cuộc trò chuyện " + item.title} onPress={() => choose(item.id)}>
          <Text style={type.heading}>{item.title}</Text>
          <Text style={type.small}>{new Date(item.updatedAt).toLocaleDateString("vi-VN")}</Text>
        </Pressable>
      ))}
    </Page>
  );
}

type ThreadProps = {
  costs: Costs;
  initial?: AssistantConversation;
  history: () => void;
  start: () => void;
};

function Thread({ costs, initial, history, start }: ThreadProps) {
  const chat = useAssistant(initial);
  const offline = useOffline();
  const list = useRef<FlatList<Message>>(null);
  const cost = costs.cost + (chat.search ? costs.searchExtra : 0);
  const blocked = !chat.consent || chat.busy || !!chat.reporting || offline;
  const scroll = () => list.current?.scrollToEnd({ animated: false });
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <TrackingHeader title="HT Assistant" />
        <View style={layout.row}>
          <Action label="Lịch sử" disabled={chat.busy} onPress={history} />
          <Action label="Trò chuyện mới" disabled={chat.busy || (!initial && !chat.messages.length)} onPress={start} />
        </View>
        <FlatList
          ref={list} style={layout.fill} contentContainerStyle={styles.messages}
          data={chat.messages} keyExtractor={(_, index) => String(index)}
          renderItem={({ item }) => <Bubble message={item} actions={chat} offline={offline} />}
          onContentSizeChange={scroll} onLayout={scroll} keyboardShouldPersistTaps="handled"
          ListHeaderComponent={initial ? <Text style={type.heading}>{initial.title}</Text> : undefined}
          ListEmptyComponent={(
            <View style={layout.stack}>
              <Text style={type.title}>Bạn muốn hỏi gì?</Text>
              <Text style={type.body}>Hỏi về bài tập, lịch tập hoặc bữa ăn. Gợi ý của AI chỉ mang tính tham khảo.</Text>
            </View>
          )}
          ListFooterComponent={(
            <View style={layout.stack}>
              {chat.busy && <Text style={type.small} accessibilityLiveRegion="polite">
                {chat.tool ? "Đang tra cứu…" : "Đang trả lời…"}
              </Text>}
              {chat.stopped && <Text style={type.small}>Đã dừng phản hồi.</Text>}
              {!!chat.error && <Notice>{chat.error}</Notice>}
              {chat.retry && <Action label="Gửi lại" disabled={blocked} onPress={() => { void chat.send(chat.retry); }} />}
              {!chat.consent && <Text style={type.small}>
                Tin nhắn, ngữ cảnh hội thoại và dữ liệu tập luyện liên quan có thể được gửi cho nhà cung cấp AI.
                Tìm kiếm thông minh có thể gửi câu hỏi đã lọc tới dịch vụ tra cứu.
              </Text>}
            </View>
          )}
        />
        <View style={styles.composer}>
          {offline && <Notice>{noNetwork}</Notice>}
          {!chat.consent ? (
            <Action label="Đồng ý xử lý dữ liệu và trò chuyện" tone="primary" onPress={() => chat.setConsent(true)} />
          ) : (
            <>
              <View style={[layout.row, styles.search]}>
                <Text style={[type.small, layout.fill]}>Tìm kiếm thông minh</Text>
                <Switch accessibilityLabel="Tìm kiếm thông minh" hitSlop={10} value={chat.search}
                  disabled={chat.busy} onValueChange={chat.setSearch} />
              </View>
              <Text style={type.caption}>
                {cost} lượt mỗi câu hỏi{chat.remaining === undefined ? "" : " · Còn " + chat.remaining + " lượt"}
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  accessibilityLabel="Tin nhắn cho trợ lý" placeholder="Nhập câu hỏi…" multiline maxLength={8000}
                  placeholderTextColor={color.secondary} style={styles.input} editable={!chat.busy}
                  value={chat.draft} onChangeText={chat.changeDraft}
                />
                {chat.busy ? <Action label="Dừng" tone="danger" onPress={chat.stop} />
                  : <Action label="Gửi" tone="primary" disabled={blocked || !chat.draft.trim()} onPress={() => { void chat.send(); }} />}
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AssistantScreen() {
  const { session, profile } = useMember();
  const [showHistory, setShowHistory] = useState(false);
  const [id, setId] = useState<string>();
  const [revision, setRevision] = useState(0);
  const access = useQuery({
    queryKey: ["assistant-access", profile.id], queryFn: session.assistant.capabilities, networkMode: "always",
  });
  const detail = useQuery({
    queryKey: ["assistant-detail", profile.id, id, revision], enabled: !!id && !showHistory && access.data?.enabled === true,
    queryFn: () => session.assistant.detail(id!), networkMode: "always",
  });
  function choose(selected?: string) {
    setId(selected);
    setRevision(value => value + 1);
    setShowHistory(false);
  }
  if (!access.isSuccess || !access.data.enabled) return (
    <Page tab>
      <TrackingHeader title="HT Assistant" />
      <ReadStatus query={access} loading="Đang kiểm tra quyền trò chuyện…" />
      {access.isSuccess && <Notice>Trợ lý AI chưa bật cho tài khoản của bạn.</Notice>}
    </Page>
  );
  if (showHistory) return <History choose={choose} />;
  if (id && !detail.isSuccess) return (
    <Page tab>
      <TrackingHeader title="HT Assistant" />
      <Action label="Lịch sử" onPress={() => setShowHistory(true)} />
      <ReadStatus query={detail} loading="Đang mở cuộc trò chuyện…" />
    </Page>
  );
  return <Thread key={revision} costs={access.data} initial={id ? detail.data : undefined}
    history={() => setShowHistory(true)} start={() => choose()} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { flex: 1, width: "100%", maxWidth: 620, alignSelf: "center", padding: space.md, gap: space.sm },
  messages: { gap: space.md, paddingVertical: space.md },
  bubble: { padding: space.md, gap: space.sm, borderRadius: radius.lg, maxWidth: "95%" },
  mine: { alignSelf: "flex-end", backgroundColor: color.subtle, borderBottomRightRadius: space.xs },
  answer: { alignSelf: "flex-start", backgroundColor: color.surface, borderBottomLeftRadius: space.xs },
  text: { color: color.text },
  cardRow: { borderTopColor: color.border, borderTopWidth: 1, paddingTop: space.sm, gap: space.xs },
  composer: { gap: space.xs, borderTopColor: color.border, borderTopWidth: 1, paddingTop: space.sm },
  search: { minHeight: size.touch },
  inputRow: { flexDirection: "row", gap: space.sm, alignItems: "flex-end" },
  input: {
    ...type.body, color: color.text, flex: 1, minHeight: size.button, maxHeight: 110, padding: space.md,
    borderWidth: 1, borderColor: color.strongBorder, backgroundColor: color.surface, borderRadius: radius.md,
  },
});
