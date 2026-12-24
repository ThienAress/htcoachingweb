import type { AssistantFeedback } from "@htcoaching/contracts";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Notice } from "../ui/controls";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import type { useAssistant } from "./useAssistant";

export type RatingActions = Pick<ReturnType<typeof useAssistant>, "rate" | "rating" | "rateError" | "busy">;

const choices = [["up", "Câu trả lời hữu ích", ThumbsUp], ["down", "Câu trả lời chưa ổn", ThumbsDown]] as const;
const said = { up: "Cảm ơn bạn đã đánh giá.", down: "Đã ghi nhận câu trả lời chưa ổn." };

/** Hai nút dưới mỗi câu trả lời, bấm lại nút đang chọn để bỏ. "Chưa ổn" vào hàng kiểm duyệt của quản trị viên như trên web. */
export function AnswerRating({ id, value, actions, offline }: {
  id: string; value: AssistantFeedback; actions: RatingActions; offline: boolean;
}) {
  const c = useTheme();
  const saving = actions.rating === id;
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.row}>
        {choices.map(([key, label, Icon]) => {
          const selected = value === key;
          return (
            <IconButton key={key} label={label} selected={selected} busy={saving} disabled={offline || actions.busy || !!actions.rating}
              style={{ backgroundColor: selected ? c.tint : "transparent" }}
              onPress={() => { void actions.rate(id, selected ? null : key); }}>
              <Icon size={20} color={selected ? c.onTint : c.secondary} />
            </IconButton>
          );
        })}
      </View>
      <Text style={[type.small, { color: c.secondary }]} accessibilityLiveRegion="polite">{value ? said[value] : ""}</Text>
      {actions.rateError === id && <Notice>Chưa lưu được đánh giá. Hãy thử lại.</Notice>}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", gap: 4, marginLeft: -14 } });
