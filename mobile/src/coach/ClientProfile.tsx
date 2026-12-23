import type { CoachClient, ProgressDays } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { OnlineDayComments, ReportComments } from "../meals/MealComments";
import { dayLabel } from "../progress/chart";
import { WellnessCharts } from "../progress/ProgressCharts";
import { font, type, useTheme } from "../theme";
import { Notice, Page } from "../ui/controls";
import { Segments } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { DayControls, WeekStrip } from "../ui/WeekStrip";
import { ClientAttention } from "./ClientAttention";
import { ClientHero } from "./ClientHero";
import { ClientAssessments } from "./ClientHistory";
import { ClientHabits } from "./ClientHabits";
import { useClientRead } from "./clientQueries";
import { CoachingSummary, JournalSummary, ProgressSummary } from "./ClientSections";
import { KeptForm, useClientForm, useKeptForm } from "./formWork";
import { Meals } from "./MealDetail";
import { lostAccess } from "./mealAccess";
import { useMeasureWork } from "./measureWork";
import { OnlineDays } from "./OnlineDays";
import { useOnlineWork } from "./onlineWork";
import { TargetSheet } from "./TargetSheet";

const sections = [
  ["nutrition", "Dinh dưỡng"], ["journal", "Nhật ký"], ["coaching", "Giáo án"],
  ["progress", "Tiến trình"], ["habits", "Thói quen"], ["health", "Sức khỏe"],
] as const;
type Section = typeof sections[number][0];
/** Màn con mở đè lên hồ sơ: kết quả đo, hoặc bài tập trực tuyến (có `day` thì mở thẳng ngày đó). */
type Panel = { name: "measure" } | { name: "online"; day?: string };
const ranges = [["7", "7 ngày"], ["30", "30 ngày"], ["90", "90 ngày"], ["180", "180 ngày"]] as const;
export type SelectedClient = Pick<CoachClient, "id" | "name"> & { sessions?: number };
type Props = {
  client: SelectedClient; close: () => void; backLabel: string; openPlans: () => void;
  /** Mục mở đầu tiên, dùng khi vừa quay lại từ giáo án. */
  initial?: Section;
  /** Báo khi đang mở bảng nhập, để mất mạng giữa chừng không làm mất phần đã nhập. */
  onEdit: (editing: boolean) => void;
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

function Overview({ client, close, backLabel, openPlans, onEdit, section, setSection, openPanel, dateKey, setDate, today }: Props & {
  section: Section; setSection: (section: Section) => void; openPanel: (panel: Panel) => void;
  dateKey: string; setDate: (date: string) => void; today: string;
}) {
  const { session, profile, mealFeedEnabled } = useMember();
  const cache = useQueryClient();
  const target = useKeptForm("target");
  const { drop } = useClientForm();
  const [message, setMessage] = useState<string>();
  const [days, setDays] = useState<ProgressDays>(30);
  const query = useClientRead([client.id, "overview", dateKey, days], () => session.coachClients.detail(client.id, dateKey, days));
  const lost = lostAccess(query.error);
  // Không còn phụ trách khách này thì bỏ luôn bảng đang nhập dở.
  useEffect(() => { if (lost) drop(); }, [lost, drop]);
  const dates = { dateKey, today, max: today, onChange: (day: string) => { if (day <= today) setDate(day); } };
  const refresh = () => cache.refetchQueries({ queryKey: ["coach-clients", profile.id, client.id], type: "active" }, { cancelRefetch: false });
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={refresh} hero={(
      <ClientHero name={lost ? undefined : client.name} fallback="Hồ sơ khách" backLabel={backLabel}
        hint={client.sessions ? "Còn " + client.sessions + " buổi" : undefined} onBack={close}>
        <SectionPicker value={section} onChange={next => { setMessage(undefined); setSection(next); }} />
      </ClientHero>
    )}>
      <View style={{ paddingTop: 12 }}><WeekStrip {...dates} plain /></View>
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        {!lost && (
          <ClientAttention clientId={client.id} dateKey={dateKey} always={section === "health"}
            openDay={day => { setMessage(undefined); setDate(day); setSection("journal"); }} />
        )}
        {section === "habits" && !lost ? <ClientHabits client={client} dateKey={dateKey} today={today} onEdit={onEdit} /> : (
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
                {section === "journal" && <JournalSummary data={data} setTarget={() => {
                  setMessage(undefined);
                  target.open({ client, day: dateKey === today ? undefined : dateKey });
                }} />}
                {section === "nutrition" && (data.nutrition ? (
                  <>
                    <Meals detail={data.nutrition} clientId={client.id} />
                    {mealFeedEnabled && <ReportComments key={data.nutrition.id} coach targetId={data.nutrition.id} />}
                  </>
                ) : <Text style={type.body}>Chưa có bữa ăn đã gửi trong ngày.</Text>)}
                {section === "coaching" && (
                  <>
                    <CoachingSummary data={data} open={openPlans} openDays={() => openPanel({ name: "online" })}
                      editDay={() => openPanel({ name: "online", day: dateKey })} />
                    {data.coachingDay && <OnlineDayComments key={dateKey} clientId={client.id} dateKey={dateKey} />}
                  </>
                )}
                {section === "progress" && <ProgressSummary data={data} open={() => openPanel({ name: "measure" })} />}
                {section === "health" && <WellnessCharts wellness={data.progress.wellness} />}
              </>
            )}
          </QueryContent>
        )}
        <DayControls {...dates} />
        {target.opened && !lost && (
          <KeptForm name="target">
            <TargetSheet client={client} onEdit={onEdit} close={saved => { target.close(); setMessage(saved); }} />
          </KeptForm>
        )}
      </View>
    </Page>
  );
}

export function ClientProfile(props: Props) {
  const today = useVietnamToday();
  const { client, onEdit } = props;
  // Phiếu đo hoặc bài tập đang soạn dở thì mở lại đúng chỗ đó.
  const measuring = useMeasureWork().work?.client.id === client.id;
  const { form } = useClientForm();
  const kept = form?.client.id === client.id ? form : undefined;
  const composing = useOnlineWork().work?.client.id === client.id || kept?.name === "onlineExercise";
  const [date, setDate] = useState(kept?.day);
  const [section, setSection] = useState<Section>(props.initial ?? (measuring ? "progress" : composing ? "coaching"
    : kept?.name === "habit" ? "habits" : kept ? "journal" : "nutrition"));
  const [panel, openPanel] = useState<Panel | undefined>(measuring ? { name: "measure" } : composing ? { name: "online" } : undefined);
  const close = () => openPanel(undefined);
  if (panel?.name === "measure") return <ClientAssessments client={client} onEdit={onEdit} close={close} />;
  if (panel) return <OnlineDays client={client} onEdit={onEdit} close={close} day={panel.day} />;
  return (
    <Overview {...props} section={section} setSection={setSection} openPanel={openPanel}
      dateKey={date ?? today} setDate={value => setDate(value === today ? undefined : value)} today={today} />
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 20, paddingTop: 16 },
  sections: { gap: 8, paddingHorizontal: 20 },
  section: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16, borderRadius: 24 },
  sectionText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
});
