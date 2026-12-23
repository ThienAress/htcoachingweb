import type { CoachingComment, Me } from "@htcoaching/contracts";
import Send from "lucide-react-native/icons/send";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { Input } from "../ui/Inputs";
import { IconButton, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";

const authors = { user: "Khách hàng", admin: "Quản trị viên", trainer: "Huấn luyện viên" };
const mealReplies = ["Đủ đạm rồi", "Thêm rau", "Bớt tinh bột"];
const workoutReplies = ["Làm tốt lắm", "Buổi sau tăng tạ", "Chú ý kỹ thuật"];

export function CoachComment({ item, me }: { item: CoachingComment; me: Me }) {
  const c = useTheme();
  const author = item.isMine ? "Bạn" : authors[item.actorRole];
  return (
    <View style={styles.comment}>
      <Avatar name={item.isMine ? me.name : author} uri={item.isMine ? me.avatar : undefined} size={40} soft={!item.isMine} />
      <Sheet style={styles.bubble}>
        {!item.isMine && <Text style={type.caption}>{author}</Text>}
        <Text style={[type.body, { color: c.text }]}>{item.status === "removed" ? "Nhận xét đã được xoá." : item.body}</Text>
        <Text style={type.small}>{dateTime.format(new Date(item.createdAt))}{item.editedAt ? ", đã sửa" : ""}</Text>
      </Sheet>
    </View>
  );
}

/** Ô nhận xét của HLV: chạm câu gợi ý để điền nhanh, vẫn sửa được trước khi gửi. */
export function CoachComposer({ value, onChange, onSend, busy, sending, workout }: {
  value: string; onChange: (text: string) => void; onSend: () => void; busy: boolean; sending: boolean; workout?: boolean;
}) {
  const c = useTheme();
  const text = value.trim();
  const disabled = busy || !text;
  return (
    <View style={{ gap: 12 }}>
      <Input label="Viết nhận xét" hideLabel placeholder="Nhận xét cho khách" value={value} onChangeText={onChange}
        maxLength={2000} multiline numberOfLines={1} editable={!busy} style={styles.input} boxStyle={styles.box} trailing={(
          <IconButton label="Gửi nhận xét" busy={sending} disabled={disabled} onPress={onSend}
            style={{ backgroundColor: disabled ? c.muted : c.primary }}>
            <Send size={20} color={disabled ? c.secondary : c.onPrimary} />
          </IconButton>
        )} />
      <View style={styles.replies}>
        {(workout ? workoutReplies : mealReplies).map(reply => (
          <Action key={reply} small label={reply} disabled={busy} style={[styles.reply, { backgroundColor: c.surface }]}
            onPress={() => { if (!text.includes(reply)) onChange(text ? text.replace(/[.!?]?$/, ". ") + reply : reply); }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  bubble: { flex: 1, minWidth: 0, gap: 4, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 },
  input: { minHeight: 50, paddingVertical: 13, textAlignVertical: "center" },
  box: { paddingRight: 4 },
  replies: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  reply: { borderRadius: 24 },
});
