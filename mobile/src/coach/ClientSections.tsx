import type { CoachClientOverview } from "@htcoaching/contracts";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { measures } from "../journal/weekly";
import { goals, ratings } from "../journal/wellness";
import { dayLabel, numberLabel } from "../progress/chart";
import { Compliance } from "../progress/Compliance";
import { BodyCharts } from "../progress/ProgressCharts";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";

type Props = { data: CoachClientOverview };
type Goal = typeof goals[number];
/** Giữ đủ số lẻ như bên khách, để mục tiêu 2,75 lít không hiện thành 2,8. */
const amount = (value: number | null, unit: string, scale = 1) =>
  value === null ? "Chưa ghi" : numberLabel(value / scale) + (unit === "%" ? "" : " ") + unit;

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

export function JournalSummary({ data: { journal, target }, setTarget }: Props & { setTarget: () => void }) {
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
      <Group title={journal ? "Trong ngày" : target ? "Mục tiêu hiện tại" : "Mục tiêu mỗi ngày"}
        trailing={<Action small label={target ? "Sửa mục tiêu" : "Đặt mục tiêu"} onPress={setTarget} />}>
        {(journal || target) && (
          <Sheet>
            {goals.map((item, index) => journal
              ? <Fact key={item.key} index={index} label={item.title} hint={goal(item)} value={amount(journal.wellness[item.key], item.unit, item.scale)} />
              : <Fact key={item.key} index={index} label={item.title} value={goal(item)?.replace("Mục tiêu ", "") ?? "Chưa đặt"} />)}
          </Sheet>
        )}
        {!!target?.note && <Text style={[type.small, styles.edge]}>Lời dặn: {target.note}</Text>}
        {!target && (
          <Text style={[type.small, styles.edge]}>Khách chưa có mục tiêu giấc ngủ, nước uống và số bước.</Text>
        )}
      </Group>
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

/** Web lưu thời gian nghỉ ở trường `weight`, dữ liệu cũ thì ghi mức tạ. */
const restLabel = (value: string) => /^\d+ ?(s|giây|phút)$/i.test(value) ? "nghỉ " + value : value;

export function CoachingSummary({ data: { coachingDay }, open, openDays, editDay }: Props & {
  open: () => void; openDays: () => void; editDay: () => void;
}) {
  const c = useTheme();
  return (
    <>
      <Sheet>
        <ListRow title="Xem và soạn giáo án" onPress={open} />
        <ListRow divider title="Bài tập trực tuyến theo ngày" onPress={openDays} />
      </Sheet>
      {!coachingDay ? (
        <View style={{ gap: 12 }}>
          <Text style={[type.body, styles.edge]}>Chưa có buổi huấn luyện trực tuyến ngày này.</Text>
          <Action label="Soạn bài cho ngày này" onPress={editDay} />
        </View>
      ) : (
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
                  hint={[item.sets && item.sets + " sets", item.reps && item.reps + " reps", item.weight && restLabel(item.weight)].filter(Boolean).join(", ") || undefined}
                  trailing={<Text style={[type.caption, { color: item.completed ? c.success : c.secondary }]}>{item.completed ? "Đã tập" : "Chưa tập"}</Text>}>
                  {!!item.feedback && <Text style={[type.small, { color: c.text }]}>{item.feedback}</Text>}
                </ListRow>
              ))}
            </Sheet>
          )}
          <Action label="Mở và sửa bài ngày này" onPress={editDay} />
        </Group>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  edge: { paddingHorizontal: 4 },
});
