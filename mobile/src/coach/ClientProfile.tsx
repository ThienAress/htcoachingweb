import type { ProgressDays } from "@htcoaching/contracts";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice } from "../meals/fields";
import { dayLabel } from "../progress/chart";
import { WellnessCharts } from "../progress/ProgressCharts";
import { type } from "../theme";
import { Action, Page } from "../ui/controls";
import { shiftDateKey } from "../ui/dates";
import { layout, QueryContent } from "../ui/QueryContent";
import { useVietnamToday } from "../ui/useVietnamToday";
import { ClientAssessments, ClientPlans } from "./ClientHistory";
import { useClientRead } from "./clientQueries";
import { CoachingSummary, Habits, JournalSummary, ProgressSummary } from "./ClientSections";
import { Meals } from "./MealDetail";

const sections = [
  ["journal", "Nhật ký"], ["nutrition", "Dinh dưỡng"], ["habits", "Thói quen"],
  ["coaching", "Giáo án"], ["health", "Sức khỏe"], ["progress", "Tiến trình"],
] as const;
type Section = typeof sections[number][0];
const ranges: ProgressDays[] = [7, 30, 90, 180];
type Props = { clientId: string; close: () => void; backLabel: string };
type History = "plans" | "measurements";

function Overview({ clientId, close, backLabel, section, setSection, open, dateKey, setDate, today }: Props & {
  section: Section; setSection: (section: Section) => void; open: (history: History) => void;
  dateKey: string; setDate: (date: string) => void; today: string;
}) {
  const { session } = useMember();
  const [days, setDays] = useState<ProgressDays>(30);
  const query = useClientRead([clientId, "overview", dateKey, days], () => session.coachClients.detail(clientId, dateKey, days));
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Action label={backLabel} onPress={close} />
      <QueryContent query={query} loading="Đang tải hồ sơ khách…">
        {data => (
          <>
            <View style={layout.stack}>
              <Text style={type.screen} accessibilityRole="header">{data.client.name}</Text>
              <View style={layout.row}>
                <Text style={type.heading} accessibilityLiveRegion="polite">{dayLabel(dateKey)}</Text>
                {dateKey !== today && <Action label="Hôm nay" disabled={query.isFetching} onPress={() => setDate(today)} />}
              </View>
              <View style={layout.row}>
                <Action label="Ngày trước" disabled={query.isFetching} onPress={() => setDate(shiftDateKey(dateKey, -1))} />
                <Action label="Ngày sau" disabled={dateKey >= today || query.isFetching} onPress={() => setDate(shiftDateKey(dateKey, 1))} />
              </View>
              <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Nội dung hồ sơ">
                {sections.map(([key, label]) => (
                  <Choice key={key} label={label} pair selected={section === key} onPress={() => setSection(key)} />
                ))}
              </View>
            </View>
            {(section === "progress" || section === "health") && (
              <View style={layout.stack}>
                <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel="Khoảng thời gian">
                  {ranges.map(value => (
                    <Choice key={value} label={value + " ngày"} selected={value === days}
                      disabled={query.isFetching} onPress={() => setDays(value)} />
                  ))}
                </View>
                <Text style={type.small}>{dayLabel(data.progress.range.startDateKey)} – {dayLabel(data.progress.range.endDateKey)}</Text>
              </View>
            )}
            {section === "journal" && <JournalSummary data={data} />}
            {section === "habits" && <Habits data={data} />}
            {section === "nutrition" && (data.nutrition
              ? <Meals detail={data.nutrition} clientId={clientId} />
              : <Text style={type.body}>Chưa có bữa ăn đã gửi trong ngày.</Text>)}
            {section === "coaching" && <CoachingSummary data={data} open={() => open("plans")} />}
            {section === "progress" && <ProgressSummary data={data} open={() => open("measurements")} />}
            {section === "health" && <WellnessCharts wellness={data.progress.wellness} />}
          </>
        )}
      </QueryContent>
    </Page>
  );
}

export function ClientProfile(props: Props) {
  const today = useVietnamToday();
  const [date, setDate] = useState<string>();
  const [section, setSection] = useState<Section>("journal");
  const [history, open] = useState<History>();
  if (history === "plans") return <ClientPlans clientId={props.clientId} close={() => open(undefined)} />;
  if (history === "measurements") return <ClientAssessments clientId={props.clientId} close={() => open(undefined)} />;
  return (
    <Overview {...props} section={section} setSection={setSection} open={open}
      dateKey={date ?? today} setDate={value => setDate(value === today ? undefined : value)} today={today} />
  );
}
