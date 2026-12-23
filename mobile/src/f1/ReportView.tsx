import type { F1Report } from "@htcoaching/contracts";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Block, Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { amount } from "../ui/Nutrition";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { ratings } from "./assessmentLabels";
import { goals, readiness } from "./labels";
import { charts, pains, phases, reviews } from "./reportLabels";

const goalLabels = new Map<string, string>(goals);
export const goalLabel = (goal: F1Report["goal"]) => goal && goalLabels.get(goal) || "Chưa có";

/** Phần dài và ít cần ngay thì gập lại, chạm để mở. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <View style={[styles.fold, { backgroundColor: c.muted }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}>
        <Text style={[type.label, { flex: 1, color: c.text }]}>{title}</Text>
        <Arrow size={20} color={c.secondary} />
      </Pressable>
      {open && <View style={{ gap: 12, paddingBottom: 16 }}>{children}</View>}
    </View>
  );
}

function Chips({ items, tone }: { items: string[]; tone: "assigned" | "fail" }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map(item => <WorkoutTag key={item} tone={tone} label={item} />)}
    </View>
  );
}

/** Khối đầu màn: phần HLV cần đọc trước. */
export function Hero({ lead, title, text }: { lead: string; title: string; text?: string }) {
  const c = useTheme();
  return (
    <Sheet ink style={styles.hero}>
      <Text style={[type.body, { color: c.silver }]}>{lead}</Text>
      <Text accessibilityRole="header" style={[type.title, { color: c.white }]}>{title}</Text>
      {!!text && <Text style={[type.body, { color: c.silver }]}>{text}</Text>}
    </Sheet>
  );
}

export function ReportHero({ report: { phase, conclusion } }: { report: F1Report }) {
  const start = phase && phases[phase];
  return <Hero lead={start?.level ? "Nên bắt đầu ở " + start.level.toLowerCase() : "Kết luận"} title={start?.title ?? "Chưa có đề xuất"} text={conclusion} />;
}

export function Facts({ facts }: { facts: readonly (readonly [string, string])[] }) {
  const c = useTheme();
  return (
    <View style={styles.facts}>
      {facts.map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={label + ": " + value} style={[styles.fact, { backgroundColor: c.muted }]}>
          <Text style={type.small}>{label}</Text>
          <Text style={[type.label, { color: c.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ReportView({ report }: { report: F1Report }) {
  const c = useTheme();
  const { reasons, plan, cautions, highlights, priorities, review, evidence, chart } = report;
  const facts = [
    ["Mức sẵn sàng", readiness[report.readiness].label], ["Mục tiêu chính", goalLabel(report.goal)],
    ["Mức thể chất chung", report.level ? ratings[report.level].label : "Chưa có"], ["Cảnh báo đau", pains[report.pain]],
  ] as const;
  return (
    <>
      <Facts facts={facts} />
      {reasons.length > 0 && <Block title="Vì sao đề xuất giai đoạn này"><Lines items={reasons} /></Block>}
      <Block title="Điểm thể chất">
        {charts.map(([key, label]) => {
          const score = chart[key];
          return (
            <View key={key} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <Text style={[type.body, { color: c.text }]}>{label}</Text>
                <Text style={[type.label, { color: c.text }]}>{score === null ? "Chưa có" : amount(score) + "/10"}</Text>
              </View>
              <Meter label={"Điểm " + label.toLowerCase()} percent={score === null ? null : score * 10} />
            </View>
          );
        })}
      </Block>
      {plan.length > 0 && <Block title="Hướng triển khai ban đầu"><Lines items={plan} /></Block>}
      {cautions.length > 0 && (
        <View style={[styles.cautions, { backgroundColor: c.warningBg }]}>
          <Block title="Cần tránh hoặc theo dõi"><Lines items={cautions} /></Block>
        </View>
      )}
      {highlights.length > 0 && <Block title="Điểm nổi bật"><Chips items={highlights} tone="fail" /></Block>}
      {priorities.length > 0 && <Block title="Nên xử lý trước"><Chips items={priorities} tone="assigned" /></Block>}
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={[type.heading, { color: c.text }]}>Nhận xét chi tiết</Text>
        {reviews.map(([key, title]) => review[key].length > 0 && <Fold key={key} title={title}><Lines items={review[key]} /></Fold>)}
        {evidence.length > 0 && (
          <Fold title="Cơ sở đánh giá">
            {evidence.map(({ label, entries }) => (
              <View key={label} style={{ gap: 4 }}>
                <Text style={[type.label, { color: c.text }]}>{label}</Text>
                {entries.map(({ name, note, result, score }, index) => {
                  const detail = [note, score === null ? "" : amount(score) + "/10 điểm", result.toLowerCase()].filter(Boolean).join(", ")
                    .replace(/^./, first => first.toUpperCase());
                  return (
                    <View key={index}>
                      <Text style={[type.body, { color: c.text }]}>{name}</Text>
                      {!!detail && <Text style={type.small}>{detail}</Text>}
                    </View>
                  );
                })}
              </View>
            ))}
          </Fold>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20, borderRadius: 24, gap: 8 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { flexGrow: 1, flexBasis: "40%", borderRadius: 16, padding: 14, gap: 2 },
  cautions: { borderRadius: 18, padding: 16 },
  fold: { borderRadius: 18, paddingHorizontal: 16 },
  head: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
});
