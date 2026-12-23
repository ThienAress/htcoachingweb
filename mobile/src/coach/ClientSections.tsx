import type { CoachClientOverview } from "@htcoaching/contracts";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { measures } from "../journal/weekly";
import { goals, ratings } from "../journal/wellness";
import { dayLabel, withUnit } from "../progress/chart";
import { Compliance } from "../progress/Compliance";
import { BodyCharts } from "../progress/ProgressCharts";
import { type, useTheme } from "../theme";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { weekdays } from "./time";

type Props = { data: CoachClientOverview };
type Goal = typeof goals[number];
const amount = (value: number | null, unit: string, scale = 1) => value === null ? "Chưa ghi" : withUnit(value / scale, unit);

function Group({ title, trailing, children }: { title: string; trailing?: ReactNode; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.title}>
        <Text style={[type.heading, { color: c.text }]} accessibilityRole="header">{title}</Text>
        {trailing}
      </View>
      {children}
    </View>
  );
}

function Fact({ label, hint, value, index }: { label: string; hint?: string; value: string; index: number }) {
  const c = useTheme();
  const missing = value === "Chưa ghi";
  return (
    <ListRow title={label} hint={hint} divider={index > 0}
      trailing={<Text style={missing ? type.small : [type.label, { color: c.text }]}>{value}</Text>} />
  );
}

export function JournalSummary({ data: { journal, target } }: Props) {
  const c = useTheme();
  const goal = ({ key, unit, scale }: Goal) => {
    const value = target?.targets[key];
    return value == null ? undefined : "Mục tiêu " + amount(value, unit, scale);
  };
  return (
    <>
      {!journal && <Text style={type.body}>Khách chưa gửi nhật ký ngày này.</Text>}
      {!!journal?.sharedNote && (
        <Sheet style={{ padding: 16, gap: 4 }}>
          <Text style={type.small}>Lời nhắn của khách</Text>
          <Text style={[type.body, { color: c.text }]}>{journal.sharedNote}</Text>
        </Sheet>
      )}
      {(journal || target) && (
        <Group title={journal ? "Trong ngày" : "Mục tiêu hiện tại"}>
          <Sheet>
            {goals.map((item, index) => journal
              ? <Fact key={item.key} index={index} label={item.title} hint={goal(item)} value={amount(journal.wellness[item.key], item.unit, item.scale)} />
              : <Fact key={item.key} index={index} label={item.title} value={goal(item)?.replace("Mục tiêu ", "") ?? "Chưa đặt"} />)}
          </Sheet>
          {!!target?.note && <Text style={[type.small, styles.edge]}>{target.note}</Text>}
        </Group>
      )}
      {journal && (
        <Group title="Cảm nhận">
          <Sheet>
            {ratings.map(({ key, label }, index) => (
              <Fact key={key} index={index} label={label}
                value={journal.wellness[key] === null ? "Chưa ghi" : journal.wellness[key] + "/10"} />
            ))}
          </Sheet>
        </Group>
      )}
    </>
  );
}

type Habit = CoachClientOverview["habits"][number];

function habitStatus(habit: Habit) {
  if (habit.completion === "completed") return "Đã hoàn thành";
  if (habit.completion === "skipped") return "Đã bỏ qua";
  if (habit.status === "paused") return "Tạm dừng";
  return habit.scheduledToday ? "Chưa ghi nhận" : "Ngoài lịch";
}

export function Habits({ data: { habits } }: Props) {
  const c = useTheme();
  if (!habits.length) return <Text style={type.body}>Chưa có thói quen được giao hoặc chia sẻ.</Text>;
  return (
    <Sheet>
      {habits.map((habit, index) => {
        const done = habit.completion === "completed";
        const days = habit.schedule.daysOfWeek;
        return (
          <ListRow key={index} divider={index > 0} title={habit.title} hint={habit.description || undefined}>
            <Text style={type.small}>
              {habit.createdByRole === "trainer" ? "HLV giao" : "Khách chia sẻ"}, {days.length === 7 ? "mỗi ngày" : days.map(i => weekdays[i]).join(", ")}
            </Text>
            <Text style={[type.caption, { color: done ? c.success : c.secondary }]}>
              {habitStatus(habit)}{habit.currentStreak ? ", chuỗi " + habit.currentStreak + " ngày" : ""}
            </Text>
          </ListRow>
        );
      })}
    </Sheet>
  );
}

export function ProgressSummary({ data: { progress, weekly }, open }: Props & { open: () => void }) {
  return (
    <>
      <Sheet><ListRow title="Kết quả đo thành phần cơ thể" onPress={open} /></Sheet>
      <Group title="Báo cáo tuần" trailing={weekly && (
        <WorkoutTag inline label={weekly.status === "reviewed" ? "Đã duyệt" : "Đã gửi"}
          tone={weekly.status === "reviewed" ? "pass" : "assigned"} />
      )}>
        {!weekly ? <Text style={[type.body, styles.edge]}>Khách chưa gửi báo cáo tuần này.</Text> : (
          <>
            <Text style={[type.small, styles.edge]}>Kỳ {dayLabel(weekly.weekStartDateKey)}</Text>
            <Sheet>
              {measures.map(({ key, label, unit }, index) => (
                <Fact key={key} index={index} label={label} value={amount(weekly.body[key], unit)} />
              ))}
            </Sheet>
          </>
        )}
      </Group>
      <BodyCharts body={progress.bodyProgress} self={false} />
      <Compliance data={progress} />
    </>
  );
}

export function CoachingSummary({ data: { coachingDay }, open }: Props & { open: () => void }) {
  const c = useTheme();
  return (
    <>
      <Sheet><ListRow title="Xem giáo án đã giao" onPress={open} /></Sheet>
      {!coachingDay ? <Text style={type.body}>Chưa có buổi huấn luyện trực tuyến ngày này.</Text> : (
        <Group title={coachingDay.title} trailing={(
          <WorkoutTag inline label={coachingDay.completed ? "Hoàn thành" : "Chưa tập"} tone={coachingDay.completed ? "pass" : "assigned"} />
        )}>
          {!!coachingDay.note && <Text style={[type.body, styles.edge]}>{coachingDay.note}</Text>}
          {!!coachingDay.feedback && (
            <Sheet style={{ padding: 16, gap: 4 }}>
              <Text style={type.small}>Phản hồi của khách</Text>
              <Text style={[type.body, { color: c.text }]}>{coachingDay.feedback}</Text>
            </Sheet>
          )}
          {coachingDay.exercises.length > 0 && (
            <Sheet>
              {coachingDay.exercises.map((item, index) => (
                <ListRow key={index} divider={index > 0} title={item.name}
                  hint={[item.sets && item.sets + " sets", item.reps && item.reps + " reps", item.weight].filter(Boolean).join(", ") || undefined}
                  trailing={<Text style={[type.caption, { color: item.completed ? c.success : c.secondary }]}>{item.completed ? "Đã tập" : "Chưa tập"}</Text>}>
                  {!!item.feedback && <Text style={[type.small, { color: c.text }]}>{item.feedback}</Text>}
                </ListRow>
              ))}
            </Sheet>
          )}
        </Group>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  edge: { paddingHorizontal: 4 },
});
