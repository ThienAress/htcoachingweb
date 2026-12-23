import type { CoachClient, ProgressDays } from "@htcoaching/contracts";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { dayLabel } from "../progress/chart";
import { WellnessCharts } from "../progress/ProgressCharts";
import { font, type, useTheme } from "../theme";
import { Page } from "../ui/controls";
import { Segments } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { DayControls, WeekStrip } from "../ui/WeekStrip";
import { ClientHero } from "./ClientHero";
import { ClientAssessments } from "./ClientHistory";
import { useClientRead } from "./clientQueries";
import { CoachingSummary, Habits, JournalSummary, ProgressSummary } from "./ClientSections";
import { Meals } from "./MealDetail";
import { lostAccess } from "./mealAccess";

const sections = [
  ["nutrition", "Dinh dưỡng"], ["journal", "Nhật ký"], ["coaching", "Giáo án"],
  ["progress", "Tiến trình"], ["habits", "Thói quen"], ["health", "Sức khỏe"],
] as const;
type Section = typeof sections[number][0];
const ranges = [["7", "7 ngày"], ["30", "30 ngày"], ["90", "90 ngày"], ["180", "180 ngày"]] as const;
export type SelectedClient = Pick<CoachClient, "id" | "name"> & { sessions?: number };
type Props = {
  client: SelectedClient; close: () => void; backLabel: string; openPlans: () => void;
  /** Mục mở đầu tiên, dùng khi vừa quay lại từ giáo án. */
  initial?: Section;
};

function SectionPicker({ value, onChange }: { value: Section; onChange: (section: Section) => void }) {
  const c = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sections}
      accessibilityRole="radiogroup" accessibilityLabel="Nội dung hồ sơ">
      {sections.map(([key, label]) => {
        const selected = key === value;
        return (
          <Pressable key={key} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }}
            onPress={() => onChange(key)} style={[styles.section, { backgroundColor: selected ? c.white : c.ink3 }]}>
            <Text style={[styles.sectionText, { color: selected ? c.ink : c.white }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Overview({ client, close, backLabel, openPlans, section, setSection, openMeasurements, dateKey, setDate, today }: Props & {
  section: Section; setSection: (section: Section) => void; openMeasurements: () => void;
  dateKey: string; setDate: (date: string) => void; today: string;
}) {
  const { session, mealFeedEnabled } = useMember();
  const [days, setDays] = useState<ProgressDays>(30);
  const query = useClientRead([client.id, "overview", dateKey, days], () => session.coachClients.detail(client.id, dateKey, days));
  const dates = { dateKey, today, max: today, onChange: (day: string) => { if (day <= today) setDate(day); } };
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })} hero={(
      <ClientHero name={lostAccess(query.error) ? undefined : client.name} fallback="Hồ sơ khách" backLabel={backLabel}
        hint={client.sessions ? "Còn " + client.sessions + " buổi" : undefined} onBack={close}>
        <SectionPicker value={section} onChange={setSection} />
      </ClientHero>
    )}>
      <View style={{ paddingTop: 12 }}><WeekStrip {...dates} plain /></View>
      <View style={styles.body}>
        <QueryContent query={query} loading="Đang tải hồ sơ khách…">
          {data => (
            <>
              {(section === "progress" || section === "health") && (
                <View style={{ gap: 8 }}>
                  <Segments label="Khoảng thời gian" options={ranges} value={String(days) as typeof ranges[number][0]}
                    disabled={query.isFetching} onChange={value => setDays(Number(value) as ProgressDays)} />
                  <Text style={type.small}>
                    {dayLabel(data.progress.range.startDateKey)} đến {dayLabel(data.progress.range.endDateKey)}
                  </Text>
                </View>
              )}
              {section === "journal" && <JournalSummary data={data} />}
              {section === "habits" && <Habits data={data} />}
              {section === "nutrition" && (data.nutrition ? (
                <>
                  <Meals detail={data.nutrition} clientId={client.id} />
                  {mealFeedEnabled && <ReportComments key={data.nutrition.id} coach targetId={data.nutrition.id} />}
                </>
              ) : <Text style={type.body}>Chưa có bữa ăn đã gửi trong ngày.</Text>)}
              {section === "coaching" && <CoachingSummary data={data} open={openPlans} />}
              {section === "progress" && <ProgressSummary data={data} open={openMeasurements} />}
              {section === "health" && <WellnessCharts wellness={data.progress.wellness} />}
            </>
          )}
        </QueryContent>
        <DayControls {...dates} />
      </View>
    </Page>
  );
}

export function ClientProfile(props: Props) {
  const today = useVietnamToday();
  const [date, setDate] = useState<string>();
  const [section, setSection] = useState<Section>(props.initial ?? "nutrition");
  const [measurements, setMeasurements] = useState(false);
  if (measurements) return <ClientAssessments clientId={props.client.id} close={() => setMeasurements(false)} />;
  return (
    <Overview {...props} section={section} setSection={setSection} openMeasurements={() => setMeasurements(true)}
      dateKey={date ?? today} setDate={value => setDate(value === today ? undefined : value)} today={today} />
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 20, paddingTop: 16 },
  sections: { gap: 8, paddingHorizontal: 20 },
  section: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: 24 },
  sectionText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
});
