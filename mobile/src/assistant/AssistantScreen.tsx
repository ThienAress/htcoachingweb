import type { AssistantCapabilities, AssistantCard, AssistantConversation } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import HistoryIcon from "lucide-react-native/icons/history";
import SquarePen from "lucide-react-native/icons/square-pen";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Square from "lucide-react-native/icons/square";
import Flag from "lucide-react-native/icons/flag";
import { useRef, useState } from "react";
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMember } from "../auth/AuthGate";
import { font, size, type, useTheme } from "../theme";
import { Toggle } from "../ui/Inputs";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { shortDate } from "../ui/dates";
import { ReadStatus } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { AnswerText } from "./AnswerText";
import { Memory } from "./Memory";
import { ThinkingDots } from "./ThinkingDots";
import { useAssistant } from "./useAssistant";

type Message = AssistantConversation["messages"][number];
type Costs = Extract<AssistantCapabilities, { enabled: true }>;
const noNetwork = "Đang mất mạng. Hãy kết nối lại để trò chuyện.";

function Card({ card }: { card: AssistantCard }) {
  const c = useTheme();
  if (card.kind === "text") {
    return <Text style={type.body}>{card.rows.map(row => row.label + " " + row.detail).join("\n")}</Text>;
  }
  return (
    <Sheet style={styles.intro}>
      <Text style={type.heading} accessibilityRole="header">{card.title}</Text>
      {card.rows.map(({ label, detail }, index) => (
        <View key={index} style={[styles.cardRow, { borderTopColor: c.border }]}>
          <Text style={type.label}>{label}</Text>
          {!!detail && <Text style={type.body}>{detail}</Text>}
        </View>
      ))}
      {card.kind === "tdeeForm" && (
        <Action label="Mở máy tính năng lượng" onPress={() => router.push("/tdee")} />
      )}
    </Sheet>
  );
}

type ReportActions = Pick<ReturnType<typeof useAssistant>, "report" | "reporting" | "reportError" | "busy">;

function Bubble({ message, actions, offline }: { message: Message; actions: ReportActions; offline: boolean }) {
  const c = useTheme();
  const mine = message.role === "user";
  const { messageId } = message;
  return (
    <View style={mine ? [styles.mine, { backgroundColor: c.panel }] : styles.answer}>
      {!!message.text && (mine
        ? <Text selectable style={[type.body, { color: c.white, fontSize: 16, lineHeight: 24 }]}>{message.text}</Text>
        : <AnswerText text={message.text} />)}
      {message.card && <Card card={message.card} />}
      {!mine && messageId && (
        message.reported ? <Text style={type.small}>Đã báo cáo nội dung.</Text> : (
          <>
            {actions.reportError === messageId && <Notice>Chưa gửi được báo cáo. Hãy thử lại.</Notice>}
            <IconButton label="Báo cáo nội dung không phù hợp" busy={actions.reporting === messageId}
              disabled={offline || actions.busy || !!actions.reporting} style={{ backgroundColor: "transparent", marginLeft: -15 }}
              onPress={() => { void actions.report(messageId); }}>
              <Flag size={18} color={c.secondary} />
            </IconButton>
          </>
        )
      )}
    </View>
  );
}

function History({ choose, back, memory }: { choose: (id?: string) => void; back: () => void; memory: () => void }) {
  const c = useTheme();
  const { session, profile } = useMember();
  const history = useQuery({
    queryKey: ["assistant-history", profile.id], queryFn: session.assistant.list, networkMode: "always",
  });
  return (
    <Page tab refreshing={history.isRefetching} onRefresh={() => { void history.refetch(); }}>
      <Header title="Lịch sử trò chuyện" onBack={back} style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <Action label="Cuộc trò chuyện mới" tone="primary" onPress={() => choose()} />
      <Sheet flat style={{ padding: 0 }}>
        <ListRow title="Trí nhớ AI" hint="Chọn điều trợ lý được nhớ về bạn" onPress={memory} />
      </Sheet>
      <ReadStatus query={history} loading="Đang tải lịch sử…" />
      {history.isSuccess && history.data.length === 0 && <Text style={type.body}>Bạn chưa có cuộc trò chuyện nào.</Text>}
      {history.isSuccess && history.data.map(item => (
        <Pressable key={item.id} style={[layout.card, { backgroundColor: c.surface }]} accessibilityRole="button"
          accessibilityLabel={"Mở cuộc trò chuyện " + item.title} onPress={() => choose(item.id)}>
          <Text style={type.heading}>{item.title}</Text>
          <Text style={type.small}>{shortDate.format(new Date(item.updatedAt))}</Text>
        </Pressable>
      ))}
    </Page>
  );
}

// Ô soạn tin bo tròn. Nút tròn chỉ hiện khi có chữ để gửi hoặc có câu trả lời để dừng.
function Composer({ chat, blocked }: { chat: ReturnType<typeof useAssistant>; blocked: boolean }) {
  const c = useTheme();
  const ready = !!chat.draft.trim();
  return (
    <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.border, boxShadow: c.lift }]}>
      <View style={styles.field}>
        <TextInput accessibilityLabel="Tin nhắn cho trợ lý" placeholder="Hỏi về ăn uống, tập luyện"
          multiline numberOfLines={1} maxLength={8000} placeholderTextColor={c.secondary} style={[styles.input, { color: c.text }]}
          editable={!chat.busy} value={chat.draft} onChangeText={chat.changeDraft} />
      </View>
      {chat.busy ? (
        <IconButton label="Dừng" onPress={chat.stop} style={styles.send}>
          <View style={[styles.circle, { backgroundColor: c.picked }]}><Square color={c.onPicked} fill={c.onPicked} size={14} /></View>
        </IconButton>
      ) : ready && (
        <IconButton label="Gửi" disabled={blocked} onPress={() => { void chat.send(); }} style={styles.send}>
          <View style={[styles.circle, { backgroundColor: c.primary }]}><ArrowUp color={c.onPrimary} size={22} strokeWidth={2.4} /></View>
        </IconButton>
      )}
    </View>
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
  const c = useTheme();
  const offline = useOffline();
  const list = useRef<FlatList<Message>>(null);
  const cost = costs.cost + (chat.search ? costs.searchExtra : 0);
  const blocked = !chat.consent || chat.busy || !!chat.reporting || offline;
  const scroll = () => list.current?.scrollToEnd({ animated: false });
  const prompts = chat.messages.length
    ? ["Giải thích kỹ hơn giúp tôi", "Cho tôi một ví dụ"]
    : ["Ăn gì trước buổi tập?", "Khởi động thế nào?"];
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Header title="HT Assistant" actions={
          <View style={styles.tools}>
            {(initial || chat.messages.length > 0) && (
              <IconButton label="Trò chuyện mới" disabled={chat.busy} onPress={start}>
                <SquarePen color={c.text} size={22} />
              </IconButton>
            )}
            <IconButton label="Lịch sử" disabled={chat.busy} onPress={history}>
              <HistoryIcon color={c.text} size={22} />
            </IconButton>
          </View>
        } />
        <FlatList
          ref={list} style={layout.fill} contentContainerStyle={styles.messages}
          data={chat.messages} keyExtractor={(_, index) => String(index)}
          renderItem={({ item }) => <Bubble message={item} actions={chat} offline={offline} />}
          onContentSizeChange={chat.messages.length ? scroll : undefined}
          onLayout={chat.messages.length ? scroll : undefined} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={(
            <Sheet style={styles.intro}>
              <Text style={type.title}>Bạn muốn hỏi gì?</Text>
              <Text style={type.body}>Hỏi về bài tập, lịch tập hoặc bữa ăn. Gợi ý của AI chỉ mang tính tham khảo.</Text>
            </Sheet>
          )}
          ListFooterComponent={(
            <View style={layout.stack}>
              {chat.busy && <ThinkingDots searching={chat.tool} />}
              {chat.stopped && <Text style={type.small}>Đã dừng phản hồi.</Text>}
              {!!chat.error && <Notice>{chat.error}</Notice>}
              {chat.retry && <Action label="Gửi lại" disabled={blocked} onPress={() => { void chat.send(chat.retry); }} />}
              {offline && <Notice>{noNetwork}</Notice>}
              {!chat.consent ? (
                <Text style={type.small}>
                  Tin nhắn, ngữ cảnh hội thoại và dữ liệu tập luyện liên quan có thể được gửi cho nhà cung cấp AI.
                  Tìm kiếm thông minh có thể gửi câu hỏi đã lọc tới dịch vụ tra cứu.
                  Bạn chỉ cần đồng ý một lần trên máy này.
                </Text>
              ) : (
                <View style={[layout.row, styles.search]}>
                  <View style={layout.fill}>
                    <Text style={type.body}>Tìm kiếm thông minh</Text>
                    <Text style={type.small}>
                      {cost} lượt mỗi câu hỏi{chat.search ? ", hoàn " + costs.searchExtra + " nếu không cần tra cứu" : ""}
                      {chat.remaining === undefined ? "" : ", còn " + chat.remaining + " lượt"}
                    </Text>
                  </View>
                  <Toggle accessibilityLabel="Tìm kiếm thông minh" value={chat.search}
                    disabled={chat.busy} onValueChange={chat.changeSearch} />
                </View>
              )}
            </View>
          )}
        />
        <View style={styles.footer}>
          {!chat.consent ? (
            <Action label="Đồng ý xử lý dữ liệu và trò chuyện" tone="primary" onPress={chat.agree} />
          ) : (
            <>
              {!chat.draft && !chat.busy && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.prompts} style={{ flexGrow: 0, marginHorizontal: -16 }}>
                  {prompts.map(prompt => (
                    <Pressable accessibilityRole="button" accessibilityLabel={prompt} key={prompt}
                      style={[styles.prompt, { backgroundColor: c.surface }]} onPress={() => chat.changeDraft(prompt)}>
                      <Text style={[type.label, { fontSize: 14 }]}>{prompt}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              <Composer chat={chat} blocked={blocked} />
              <Text style={[type.small, { textAlign: "center" }]}>Trợ lý có thể sai. Đau hoặc có bệnh, hãy gặp bác sĩ.</Text>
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
  const [showMemory, setShowMemory] = useState(false);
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
      <Header title="HT Assistant" style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <ReadStatus query={access} loading="Đang kiểm tra quyền trò chuyện…" />
      {access.isSuccess && <Notice>Trợ lý AI chưa bật cho tài khoản của bạn.</Notice>}
    </Page>
  );
  if (showMemory) return <Memory back={() => setShowMemory(false)} />;
  if (showHistory) return <History choose={choose} back={() => setShowHistory(false)} memory={() => setShowMemory(true)} />;
  if (id && !detail.isSuccess) return (
    <Page tab>
      <Header title="HT Assistant" style={{ paddingHorizontal: 0, paddingTop: 0 }} />
      <Action label="Lịch sử" onPress={() => setShowHistory(true)} />
      <ReadStatus query={detail} loading="Đang mở cuộc trò chuyện…" />
    </Page>
  );
  return <Thread key={revision} costs={access.data} initial={id ? detail.data : undefined}
    history={() => setShowHistory(true)} start={() => choose()} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, width: "100%", maxWidth: size.content, alignSelf: "center" },
  tools: { flexDirection: "row", gap: 8 },
  intro: { gap: 12, padding: 20 },
  messages: { gap: 16, paddingVertical: 12, paddingHorizontal: 16 },
  mine: { alignSelf: "flex-end", maxWidth: "80%", paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: 20, borderBottomRightRadius: 6 },
  answer: { alignSelf: "flex-start", maxWidth: "91%", gap: 12 },
  cardRow: { borderTopWidth: 1, paddingTop: 8, gap: 4 },
  footer: { gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 26 },
  prompts: { paddingHorizontal: 16, gap: 8 },
  prompt: { minHeight: size.touch, justifyContent: "center", paddingHorizontal: 16, borderRadius: 24 },
  search: { minHeight: size.touch },
  composer: { flexDirection: "row", gap: 4, alignItems: "flex-end", minHeight: 66, paddingVertical: 8, paddingLeft: 20,
    paddingRight: 8, borderWidth: 1, borderRadius: 33 },
  // Chữ một dòng nằm giữa ô, nhiều dòng thì ô cao lên và nút vẫn ở đáy.
  field: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: "center" },
  input: { fontFamily: font.regular, fontSize: 17, maxHeight: 120, padding: 0 },
  send: { backgroundColor: "transparent" },
  circle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
