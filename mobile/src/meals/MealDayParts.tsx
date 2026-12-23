import { router } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Camera from "lucide-react-native/icons/camera";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { MealCover } from "../ui/QuickSheet";
import { Header, IconButton, Sheet } from "../ui/Surfaces";

export function MealHeader({ actions, calendar }: { actions: boolean; calendar: () => void }) {
  const c = useTheme();
  return <Header title="Bữa ăn" back={false} actions={actions && (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <IconButton label="Chọn ngày" onPress={calendar}>
        <CalendarDays color={c.text} size={22} />
      </IconButton>
      <IconButton label="Thực đơn" onPress={() => router.push("/meal-plans")}>
        <BookOpen color={c.text} size={22} />
      </IconButton>
    </View>
  )} />;
}

type EmptyProps = { camera: () => void; plan: () => void; coaching: boolean; today: boolean };

export function FirstMeal({ camera, plan, coaching, today }: EmptyProps) {
  const c = useTheme();
  return (
    <View style={{ gap: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Chụp bữa ăn" onPress={camera}
        style={[styles.cover, { backgroundColor: c.ink }]}>
        <MealCover />
        <Text style={[type.title, styles.title, { color: c.white }]}>Chụp bữa đầu tiên</Text>
        <Text style={[type.body, { fontSize: 16, color: c.white }]}>
          {coaching ? "Một tấm ảnh là đủ để HLV nhận xét." : "Lưu ảnh cùng những món bạn đã ăn."}
        </Text>
        <View style={[styles.camera, { backgroundColor: c.brand }]}>
          <Camera size={22} color={c.ink} />
          <Text style={[type.label, { fontFamily: font.bold, color: c.ink }]}>Chụp bữa ăn</Text>
        </View>
      </Pressable>
      <Action label={"Ghi theo thực đơn " + (today ? "hôm nay" : "trong ngày")} onPress={plan} />
    </View>
  );
}

export function SubmitDay({ confirm, today, eaten, problem, onConfirm, onSubmit }: {
  confirm: boolean; today: boolean; eaten: boolean; problem: string;
  onConfirm: (confirm: boolean) => void; onSubmit: () => void;
}) {
  const c = useTheme();
  return confirm ? (
    <Sheet style={{ padding: 16, gap: 12 }}>
      <Text style={type.body}>
        Sau khi nộp, bạn không thể sửa bữa ăn trong ngày. Các bữa đang chờ sẽ được gửi trước khi nộp.
      </Text>
      {problem ? <Notice>{problem}</Notice> : null}
      <Action label="Xác nhận nộp" tone="primary" disabled={!eaten} onPress={onSubmit} />
      <Action label="Huỷ" onPress={() => onConfirm(false)} />
    </Sheet>
  ) : (
    <Sheet ink style={styles.submit}>
      <View style={{ flexGrow: 1, flexBasis: 160 }}>
        <Text style={[type.label, { color: c.white, fontFamily: font.bold }]}>
          {today ? "Nộp dinh dưỡng hôm nay" : "Nộp dinh dưỡng trong ngày"}
        </Text>
        <Text style={[type.body, { fontSize: 14, lineHeight: 20, color: c.silver }]}>
          {eaten ? "Nộp xong sẽ không sửa được bữa đã ghi." : "Xác nhận ít nhất một bữa đã ăn để nộp cho huấn luyện viên."}
        </Text>
      </View>
      <Action label="Nộp" accessibilityLabel="Nộp dinh dưỡng" small disabled={!eaten}
        style={{ backgroundColor: c.surface }} onPress={() => onConfirm(true)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  cover: { minHeight: 300, padding: 20, gap: 4, overflow: "hidden", borderRadius: 26, justifyContent: "flex-end" },
  title: { fontSize: 30, lineHeight: 40 },
  camera: {
    marginTop: 12, padding: 10, minHeight: 52, gap: 8, flexDirection: "row", flexWrap: "wrap",
    justifyContent: "center", alignItems: "center", borderRadius: 14,
  },
  submit: { padding: 16, paddingLeft: 18, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
});
