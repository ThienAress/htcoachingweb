import type { CoachingComment, MealDay, Today, Training } from "@htcoaching/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import ClipboardCheck from "lucide-react-native/icons/clipboard-check";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import MessageCircle from "lucide-react-native/icons/message-circle";
import ScanLine from "lucide-react-native/icons/scan-line";
import TrendingUp from "lucide-react-native/icons/trending-up";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../auth/member";
import { font, size, type, useTheme } from "../theme";
import { readable } from "../ui/Catalog";
import { Action, Notice } from "../ui/controls";
import { hour, vietnamDateKey } from "../ui/dates";
import { amount } from "../ui/Nutrition";
import { layout } from "../ui/QueryContent";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { exerciseType, muscleLabel } from "../workouts/labels";
import { SessionArt } from "./SessionArt";
import { TaskDisc } from "./Barbell";

export function Shortcuts({ progress = false, libraries = true }: { progress?: boolean; libraries?: boolean }) {
  const { assistantEnabled } = useMember();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const items = [
    { label: "Công thức nấu ăn", name: "Công thức", icon: BookOpen, show: libraries,
      open: () => router.navigate("/recipes") },
    { label: "Hệ thống bài tập", name: "Bài tập", icon: Dumbbell, show: libraries,
      open: () => router.navigate("/exercises") },
    { label: "Mở tiến trình cơ thể", name: "Tiến trình", icon: TrendingUp, show: progress,
      open: () => router.push("/progress") },
    { label: "Trò chuyện với HT Assistant", name: "Trợ lý HT", icon: MessageCircle, show: assistantEnabled,
      open: () => router.push("/assistant") },
  ].filter(item => item.show);
  if (!items.length) return null;
  return (
    <View style={styles.shortcuts}>
      {items.map(({ label, name, icon: Icon, open }) => (
        <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={open}
          style={[styles.shortcut, width / fontScale < 325 && { flexBasis: "50%" }]}>
          <View style={[styles.icon, { backgroundColor: c.surface }]}><Icon size={24} color={c.primary} /></View>
          <Text style={[type.caption, { textAlign: "center", color: c.text }]}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ScanShortcut() {
  const { mealScanEnabled } = useMember();
  const c = useTheme();
  return mealScanEnabled && <Action label="Quét món ăn" icon={<ScanLine color={c.primary} size={20} />}
    onPress={() => router.push("/meal-scan")} />;
}

function mealHint(meals: MealDay | undefined, progress: number | null) {
  if (!meals) {
    if (progress === null) return "Chưa có thực đơn áp dụng";
    return progress === 100 ? "Đã hoàn thành" : "Tiến độ thực đơn " + progress + "%";
  }
  const count = meals.entries.filter(entry => entry.status === "eaten").length;
  if (!count) return "Chưa ghi bữa nào";
  const target = meals.assignment?.totals.calories;
  const eaten = meals.dailyTotals.calories;
  const detail = !target ? "đã ăn " + amount(eaten) : (eaten > target ? "vượt " : "còn ") + amount(Math.abs(target - eaten));
  return "Đã ghi " + count + " bữa, " + detail + " kcal";
}

function Tasks({ day }: { day: Today }) {
  const c = useTheme();
  const { profile } = useMember();
  const { training, nutrition, journal } = day.summary.moduleProgress;
  const self = day.accessMode === "self_managed";
  const dateKey = day.dateKey;
  // Chỉ theo dõi dữ liệu đã tải ở các màn tương ứng, không phát thêm yêu cầu trên Hôm nay.
  const history = readable(useQuery<Training>({ queryKey: ["training", profile.id], queryFn: skipToken }));
  const meals = readable(useQuery<MealDay>({ queryKey: ["meals", profile.id, dateKey], queryFn: skipToken }));
  const comments = readable(useQuery<{ items: CoachingComment[] }>({
    queryKey: ["comments", profile.id, meals?.journalId, "daily_journal", 1], queryFn: skipToken,
  }));
  const coachNote = !self && meals?.journalId && comments?.items.find(row =>
    row.actorRole === "trainer" && row.status === "visible" && !row.isMine);
  const checkin = history?.checkins.find(row => vietnamDateKey(new Date(row.time)) === dateKey);
  const trainingHint = training.percent === 100
    ? checkin ? [muscleLabel(checkin.muscle), "xong lúc " + hour.format(new Date(checkin.time))].filter(Boolean).join(", ")
      : "Đã tập xong"
    : training.percent === null ? "Chưa có lịch tập" : "Tiến độ tập luyện " + training.percent + "%";
  const mealsOpen = () => router.push({ pathname: "/meals", params: { dateKey } });
  return (
    <>
      <Sheet style={{ paddingVertical: 4 }}>
        {!self && <ListRow title="Tập luyện" hint={trainingHint} label="Mở lịch tập trong tuần"
          leading={<TaskDisc done={training.percent === 100} />}
          onPress={() => router.push({ pathname: "/training-schedule", params: { dateKey } })} />}
        <ListRow title="Bữa ăn" hint={mealHint(meals, nutrition.percent)} label="Mở bữa ăn trong ngày"
          leading={<TaskDisc done={nutrition.percent === 100} />} divider={!self} onPress={mealsOpen} />
        <ListRow title="Nhật ký" label="Mở nhật ký và thói quen" divider
          hint={journal.percent === 100 ? "Đã hoàn thành" : "Giấc ngủ, thói quen"}
          leading={<TaskDisc done={journal.percent === 100} />}
          trailing={journal.percent === 100 ? undefined : (
            <View style={[styles.record, { backgroundColor: c.primary }]}>
              <Text style={[type.caption, { fontFamily: font.bold, fontSize: 14, color: c.onPrimary }]}>Ghi</Text>
            </View>
          )}
          onPress={() => router.push({ pathname: "/journal", params: { dateKey } })} />
      </Sheet>
      {coachNote && (
        <ListRow flat title="Nhận xét của HLV" hint={coachNote.body} style={{ paddingVertical: 0, marginHorizontal: 4 }}
          leading={<View style={[styles.avatar, { backgroundColor: c.panel }]}><MessageCircle color={c.white} size={22} /></View>}
          onPress={mealsOpen} />
      )}
    </>
  );
}

export function Overview({ day }: { day: Today }) {
  const c = useTheme();
  const self = day.accessMode === "self_managed";
  const schedule = day.nextSchedule;
  const { completionPercent, dayStatus } = day.summary;
  const status = {
    not_started: "Chưa bắt đầu", in_progress: "Đang thực hiện", completed: "Đã hoàn thành",
    submitted: self ? "Đã lưu" : "Đã gửi HLV", rest_day: "Ngày nghỉ", unavailable: "Đang cập nhật",
  };
  return (
    <>
      {day.eligibility.status === "inactive" && (
        <Text style={type.body}>Gói huấn luyện hiện không hoạt động. Bạn vẫn có thể xem dữ liệu lịch sử của chính mình.</Text>
      )}
      {day.partialErrors.length > 0 &&
        <Notice tone="part">Một phần dữ liệu đang tạm gián đoạn. Bạn có thể kéo xuống để thử lại.</Notice>}
      <Tasks day={day} />
      <Shortcuts progress />
      {self && (
        <Sheet>
          <ListRow title="Đánh giá bản thân" hint="Tự kiểm tra thể lực, nhận gợi ý tập và ăn"
            leading={<ClipboardCheck size={24} color={c.primary} />} onPress={() => router.push("/self-assessment")} />
        </Sheet>
      )}
      {schedule && !self ? (
        <View style={layout.stack}>
          <Text style={type.title} accessibilityRole="header">Buổi tiếp theo</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={"Xem lịch tập " + exerciseType(schedule.exerciseType)}
            onPress={() => router.push({ pathname: "/training-schedule", params: { dateKey: day.dateKey } })}
            style={[styles.schedule, { backgroundColor: c.ink2 }]}>
            <SessionArt />
            <Text style={[type.title, styles.exercise, { color: c.white }]}>{exerciseType(schedule.exerciseType)}</Text>
            <Text style={[type.body, { color: c.white }]}>
              {schedule.startTime} đến {schedule.endTime}{schedule.notes && ", " + schedule.notes}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Action label="Hoàn thiện nhật ký trong ngày"
          onPress={() => router.push({ pathname: "/journal", params: { dateKey: day.dateKey } })} />
      )}
      <View style={layout.stack}>
        <View style={layout.row}>
          <Text style={type.label}>{status[dayStatus]}</Text>
          <Text style={layout.accent}>{completionPercent}%</Text>
        </View>
        <Meter label="Hoàn thành trong ngày" percent={completionPercent} />
        {!self && <Text style={type.small}>Ghi kết quả từng bài trong giáo án sắp có trên app.</Text>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  record: { paddingHorizontal: 16, borderRadius: 12, minHeight: 44, justifyContent: "center", maxWidth: "42%" },
  shortcut: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 60, minHeight: size.touch, alignItems: "center", gap: 8 },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  icon: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  schedule: { overflow: "hidden", minHeight: 148, borderRadius: 20, justifyContent: "flex-end", paddingHorizontal: 18, paddingVertical: 16 },
  exercise: { fontSize: 26, lineHeight: 36, marginTop: 12 },
});
