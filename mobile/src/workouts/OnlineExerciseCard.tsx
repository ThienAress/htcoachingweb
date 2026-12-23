import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Lock from "lucide-react-native/icons/lock";
import { Pressable, StyleSheet, View } from "react-native";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { ExerciseNote } from "./ExerciseNote";
import { ExerciseVideo } from "./ExerciseVideo";
import { isDone, type OnlineDay, type OnlineExercise } from "./onlineDay";
import { VideoLink } from "./VideoLink";

type Props = {
  day: OnlineDay; item: OnlineExercise; number: number; open: boolean; toggle: (open: boolean) => void;
  /** Tên bài phải quay xong trước, như thứ tự trên web. */
  after?: string;
  /** Có khi bài này đã xong và bài kế tiếp chưa tập. */
  next?: () => void;
};

export function OnlineExerciseCard({ day, item, number, open, toggle, after, next }: Props) {
  const c = useTheme();
  const done = isDone(item);
  const { sets, reps, rest, videoUrl, videoUrl2 } = item;
  const details = [sets + "\u00a0sets", reps && reps + "\u00a0reps", rest && "nghỉ\u00a0" + rest].filter(Boolean).join(", ");
  const status = done ? "Đã tập" : after ? "Quay xong bài " + after + " để mở" : "";
  // Chỉ mở đường dẫn web. Video cũ lưu trên máy chủ không mở được ngoài trang web.
  const demos = [videoUrl, videoUrl2].filter(url => /^https?:\/\//i.test(url));
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Sheet>
      <Pressable accessibilityRole="button" accessibilityLabel={["Bài " + number + ", " + item.name, details, status].filter(Boolean).join(", ")}
        accessibilityState={{ expanded: open, disabled: !!after }} disabled={!!after} onPress={() => toggle(!open)}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}>
        <View style={[styles.number, { backgroundColor: done ? c.successBg : after ? c.muted : c.tint }]}>
          {done ? <Check size={20} color={c.success} /> : after ? <Lock size={18} color={c.secondary} /> :
            <Text style={[type.label, { color: c.onTint }]}>{number}</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: after ? c.secondary : c.text }]}>{item.name}</Text>
          <Text style={[type.small, { color: c.secondary }]}>{details}</Text>
          {!!status && <Text style={[type.small, { color: done ? c.success : c.secondary }]}>{status}</Text>}
        </View>
        {!after && <Chevron size={20} color={c.secondary} />}
      </Pressable>
      {!after && (
        // Thu gọn chỉ ẩn đi, để cảm nhận đang gõ và video đang gửi không bị mất.
        <View style={[styles.body, !open && { display: "none" }]}>
          {demos.length > 0 && (
            <View style={styles.demos}>
              {demos.map((url, index) => {
                const label = demos.length > 1 ? "Xem video mẫu " + (index + 1) : "Xem video mẫu";
                return <VideoLink key={index} label={label} spoken={label + " bài " + item.name} find={() => url} />;
              })}
            </View>
          )}
          <ExerciseVideo day={day} item={item} onStart={() => toggle(true)} />
          <ExerciseNote day={day} item={item} />
          {next && <Action label="Sang bài tiếp theo" tone="tint" onPress={next} />}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, minHeight: 64 },
  number: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 18 },
  demos: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
