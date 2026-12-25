import { router } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Camera from "lucide-react-native/icons/camera";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { fullDate, shiftDateKey } from "../ui/dates";
import { MealCover } from "../ui/QuickSheet";
import { BottomSheet, Header, IconButton, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WeekStrip } from "../ui/WeekStrip";

export function MealHeader({ calendar }: { calendar: () => void }) {
  const c = useTheme();
  return <Header title="Bữa ăn" back={false} actions={(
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

export function DayPicker({ dateKey, today, onChange, close }: {
  dateKey: string; today: string; onChange: (dateKey: string) => void; close: () => void;
}) {
  const [picked, setPicked] = useState(dateKey);
  const move = (days: number) => setPicked(shiftDateKey(picked, days));
  return (
    <BottomSheet label="Chọn ngày" close={close}>
      <View>
        <Text style={type.title} accessibilityRole="header">Chọn ngày</Text>
        <Text style={type.body} accessibilityLiveRegion="polite">
          {fullDate.format(new Date(picked + "T12:00:00+07:00"))}
        </Text>
      </View>
      <View style={{ marginHorizontal: -12 }}>
        <WeekStrip dateKey={picked} today={today} onChange={setPicked} />
      </View>
      <View style={styles.weeks}>
        <Action small label="Tuần trước" onPress={() => move(-7)} />
        {picked !== today && <Action small tone="link" label="Hôm nay" onPress={() => setPicked(today)} />}
        <Action small label="Tuần sau" onPress={() => move(7)} />
      </View>
      <Action big tone="primary" label="Xem ngày này" onPress={() => { close(); onChange(picked); }} />
    </BottomSheet>
  );
}

type EmptyProps = {
  camera: () => void; plan: () => void; coaching: boolean; today: boolean;
  /** Đã tải được ngày này. Lúc mất mạng thì chưa biết khách đã ghi bữa nào chưa. */
  known: boolean;
};

export function FirstMeal({ camera, plan, coaching, today, known }: EmptyProps) {
  const c = useTheme();
  return (
    <View style={{ gap: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Chụp bữa ăn" onPress={camera}
        style={[styles.cover, { backgroundColor: c.ink }]}>
        <MealCover />
        <Text style={[type.title, styles.title, { color: c.white }]}>{known ? "Chụp bữa đầu tiên" : "Chụp bữa vừa ăn"}</Text>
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
      <Action label="Hủy" onPress={() => onConfirm(false)} />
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
    justifyContent: "center", alignItems: "center", alignContent: "center", borderRadius: 14,
  },
  weeks: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  submit: { padding: 16, paddingLeft: 18, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
});
