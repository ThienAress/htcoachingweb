import type { F1Summary, F1SummaryStage } from "@htcoaching/contracts";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Block } from "../selfAssessment/PlanSections";
import { font, type, useTheme } from "../theme";
import { Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { Segments } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { FactRows } from "./FactRows";
import { MeasureRows, Schedule } from "./PredictionView";
import { useF1Read } from "./queries";
import { measures, phaseNames } from "./reportLabels";
import { outcomes } from "./stageLabels";
import { SummaryHero } from "./SummaryHero";
import { assessmentRows, bodyRows, customerRows, goalRows, healthRows, testRows } from "./summaryRows";

function Fold({ title, initial, children }: { title: string; initial?: boolean; children: ReactNode }) {
  const c = useTheme();
  const [open, setOpen] = useState(!!initial);
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <View style={{ borderTopWidth: 1, borderColor: c.border }}>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}>
        <Text style={[type.heading, { flex: 1, color: c.text }]}>{title}</Text>
        <Arrow size={20} color={c.secondary} />
      </Pressable>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

function Plain({ children }: { children: string }) {
  const c = useTheme();
  return <Text style={[type.body, { color: c.text }]}>{children}</Text>;
}

function Result({ result: { score, decision, measuredOn, warnings, measures: rows } }: { result: NonNullable<F1SummaryStage["result"]> }) {
  const c = useTheme();
  const { label, tone } = outcomes[decision];
  const color = tone === "pass" ? c.success : c.warning;
  return (
    <>
      <View accessible style={[styles.score, { backgroundColor: tone === "pass" ? c.successBg : c.warningBg }]}>
        <Text style={[styles.percent, { color }]}>{amount(score) + "%"}</Text>
        <Text style={[type.body, { flex: 1, color }]}>{label + ", đo ngày " + shortDate.format(new Date(measuredOn + "T12:00:00+07:00")) + "."}</Text>
      </View>
      {warnings.map(text => <TimeWarning key={text}>{text}</TimeWarning>)}
      <MeasureRows rows={rows.map(({ key, start, actual }) => {
        const [name, unit] = measures[key];
        return { label: name, unit, from: start === null || start === actual ? "" : amount(start), to: amount(actual!) + unit, note: "" };
      })} />
    </>
  );
}

function Plan({ plan, designed }: { plan: NonNullable<F1SummaryStage["plan"]>; designed: boolean }) {
  return (
    <>
      <WorkoutTag tone={designed ? "assigned" : "draft"} label={designed ? "HLV thiết kế" : "Hệ thống đề xuất"} />
      <Plain>{phaseNames[plan.phase] + ", " + amount(plan.weeks) + "\u00a0tuần."}</Plain>
      {!!plan.objective && <Plain>{plan.objective}</Plain>}
      {plan.schedule && <Schedule schedule={plan.schedule} />}
    </>
  );
}

function Assessment({ assessment }: { assessment: NonNullable<F1Summary["assessment"]> }) {
  return (
    <>
      <FactRows rows={assessmentRows(assessment)} />
      <Block title="Các bài đã test"><MeasureRows rows={testRows(assessment)} /></Block>
      {!!assessment.notes && <Block title="Ghi chú của HLV"><Plain>{assessment.notes}</Plain></Block>}
    </>
  );
}

/** Kết quả đã có thì nằm đầu, vì đó là điều HLV mở báo cáo để xem. */
function StageReport({ stage: { order, plan, designed, body, profile, result }, summary: { customer, assessment } }: { stage: F1SummaryStage; summary: F1Summary }) {
  const c = useTheme();
  const first = order === 1;
  const figures = first ? customerRows(customer, body) : bodyRows(body);
  const plans = plan && <Fold title={"Kế hoạch giai đoạn " + order} initial={!first}><Plan plan={plan} designed={designed} /></Fold>;
  return (
    <View style={{ borderBottomWidth: 1, borderColor: c.border }}>
      {result && <Fold initial title={"Kết quả cuối giai đoạn " + order}><Result result={result} /></Fold>}
      {!first && plans}
      {figures.length > 0 && <Fold initial title={first ? "Thông tin khách hàng" : "Số đo đầu giai đoạn"}><FactRows rows={figures} /></Fold>}
      {profile && (
        <>
          <Fold title="Sức khỏe và lối sống"><FactRows rows={healthRows(profile)} /></Fold>
          <Fold title="Mục tiêu và tập luyện"><FactRows rows={goalRows(profile)} /></Fold>
        </>
      )}
      {first && (
        <Fold title="Đánh giá thể chất">
          {assessment ? <Assessment assessment={assessment} /> : <Plain>Chưa đánh giá thể chất.</Plain>}
        </Fold>
      )}
      {first && plans}
      {plan && !result && <Fold initial title={"Kết quả cuối giai đoạn " + order}><Plain>{"Chưa đánh giá cuối giai đoạn " + order + "."}</Plain></Fold>}
    </View>
  );
}

/** Toàn bộ hồ sơ của một khách theo từng giai đoạn đã mở, chỉ để xem. */
export function Summary({ id, close }: { id: string; close: () => void }) {
  const { session: { f1Customers } } = useMember();
  const query = useF1Read([id, "summary"], () => f1Customers.summary(id));
  const [chosen, choose] = useState("1");
  const summary = query.data;
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Báo cáo tổng quát" backLabel="Hồ sơ khách F1" onBack={close} />
      {summary && <View style={styles.hero}><SummaryHero summary={summary} /></View>}
      <Sheet one flat style={{ gap: 16 }}>
        <QueryContent query={query} loading="Đang tải báo cáo…">
          {data => {
            const stage = data.stages.find(({ order }) => String(order) === chosen) ?? data.stages[0]!;
            return (
              <>
                {data.stages.length > 1 && (
                  <Segments label="Chọn giai đoạn" value={String(stage.order)} onChange={choose}
                    options={data.stages.map(({ order }) => [String(order), "Giai đoạn " + order] as const)} />
                )}
                <StageReport key={stage.order} stage={stage} summary={data} />
              </>
            );
          }}
        </QueryContent>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  head: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12 },
  body: { gap: 12, paddingBottom: 20 },
  score: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  percent: { fontFamily: font.display, fontSize: 26, lineHeight: 38 },
});
