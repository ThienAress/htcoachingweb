import type { CoachClientOverview } from "@htcoaching/contracts";
import { Text, View } from "react-native";
import { measures } from "../journal/weekly";
import { goals, ratings } from "../journal/wellness";
import { dayLabel, withUnit } from "../progress/chart";
import { Compliance } from "../progress/Compliance";
import { BodyCharts } from "../progress/ProgressCharts";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { weekdays } from "./time";

type Props = { data: CoachClientOverview };
const amount = (value: number | null, unit: string) => value === null ? "Chưa ghi" : withUnit(value, unit);

export function JournalSummary({ data: { journal, target } }: Props) {
  return (
    <>
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Nhật ký trong ngày</Text>
        {!journal ? <Text style={type.body}>Khách chưa gửi nhật ký ngày này.</Text> : (
          <>
            {goals.map(({ key, title, unit }) => (
              <View style={layout.row} key={key}>
                <Text style={type.body}>{title}</Text>
                <Text style={type.label}>{amount(journal.wellness[key], key === "waterMl" ? "ml" : unit)}</Text>
              </View>
            ))}
            {ratings.map(({ key, label }) => (
              <View style={layout.row} key={key}>
                <Text style={type.body}>{label}</Text>
                <Text style={type.label}>{journal.wellness[key] === null ? "Chưa ghi" : journal.wellness[key] + "/10"}</Text>
              </View>
            ))}
            {!!journal.sharedNote && <Text style={type.body}>{journal.sharedNote}</Text>}
          </>
        )}
      </View>
      {target && (
        <View style={layout.card}>
          <Text style={type.heading} accessibilityRole="header">Mục tiêu hiện tại</Text>
          {goals.map(({ key, title, unit }) => (
            <Text key={key} style={type.body}>{title} · {amount(target.targets[key], key === "waterMl" ? "ml" : unit)}</Text>
          ))}
          {!!target.note && <Text style={type.small}>{target.note}</Text>}
        </View>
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
  if (!habits.length) return <Text style={type.body}>Chưa có thói quen được giao hoặc chia sẻ.</Text>;
  return habits.map((habit, index) => (
    <View key={index} style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">{habit.title}</Text>
      <Text style={layout.accent}>{habitStatus(habit)} · Chuỗi {habit.currentStreak} ngày</Text>
      {!!habit.description && <Text style={type.body}>{habit.description}</Text>}
      <Text style={type.small}>
        {habit.createdByRole === "trainer" ? "HLV giao" : "Khách chia sẻ"} · {habit.schedule.daysOfWeek.map(i => weekdays[i]).join(", ")}
      </Text>
    </View>
  ));
}

export function ProgressSummary({ data: { progress, weekly }, open }: Props & { open: () => void }) {
  return (
    <>
      <Action label="Kết quả đo thành phần cơ thể" onPress={open} />
      <View style={layout.card}>
        <Text style={type.heading} accessibilityRole="header">Báo cáo tuần</Text>
        {!weekly ? <Text style={type.body}>Khách chưa gửi báo cáo tuần này.</Text> : (
          <>
            <Text style={layout.accent}>
              Kỳ {dayLabel(weekly.weekStartDateKey)} · {weekly.status === "reviewed" ? "Đã duyệt" : "Đã gửi"}
            </Text>
            {measures.map(({ key, label, unit }) => (
              <View style={layout.row} key={key}>
                <Text style={type.body}>{label}</Text>
                <Text style={type.label}>{amount(weekly.body[key], unit)}</Text>
              </View>
            ))}
          </>
        )}
      </View>
      <BodyCharts body={progress.bodyProgress} self={false} />
      <Compliance data={progress} />
    </>
  );
}

export function CoachingSummary({ data: { coachingDay }, open }: Props & { open: () => void }) {
  return (
    <>
      <Action label="Xem giáo án đã giao" onPress={open} />
      {!coachingDay ? <Text style={type.body}>Chưa có buổi huấn luyện trực tuyến ngày này.</Text> : (
        <>
          <View style={layout.card}>
            <Text style={type.heading} accessibilityRole="header">{coachingDay.title}</Text>
            <Text style={layout.accent}>{coachingDay.completed ? "Đã hoàn thành" : "Chưa hoàn thành"}</Text>
            {!!coachingDay.note && <Text style={type.body}>{coachingDay.note}</Text>}
            {!!coachingDay.feedback && <Text style={type.body}>Phản hồi của khách · {coachingDay.feedback}</Text>}
          </View>
          {coachingDay.exercises.map((item, index) => (
            <View key={index} style={layout.card}>
              <Text style={type.heading}>{item.name}</Text>
              <Text style={type.body}>{[item.sets && item.sets + " hiệp", item.reps && item.reps + " lần", item.weight]
                .filter(Boolean).join(" · ")}</Text>
              <Text style={type.label}>{item.completed ? "Đã tập" : "Chưa tập"}</Text>
              {!!item.feedback && <Text style={type.body}>{item.feedback}</Text>}
            </View>
          ))}
        </>
      )}
    </>
  );
}
