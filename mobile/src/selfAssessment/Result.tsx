import type { SelfAssessment, SelfAssessmentCompleted, SelfAssessmentResult } from "@htcoaching/contracts";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { numberText } from "../journal/numbers";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { Segments } from "../ui/Inputs";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { levelLabels, levels, metricLabels, metricUnits, variantLabels, type Level } from "./labels";
import { FoodPlan, Insights, TrainingPlan } from "./PlanSections";

/** Năm nấc cao dần, sáng tới mức đạt được. */
function LevelScale({ level, ink, height = 28 }: { level: Level | null; ink?: boolean; height?: number }) {
  const c = useTheme();
  const reached = level ? levels.indexOf(level) + 1 : 0;
  return (
    <View aria-hidden style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height }}>
      {levels.map((item, index) => (
        <View key={item} style={{
          width: ink ? 18 : 8, height: height * (0.36 + index * 0.16), borderRadius: 3,
          backgroundColor: index < reached ? c.brand : ink ? c.ghost : c.unlit,
        }} />
      ))}
    </View>
  );
}

function MetricRow({ row, first }: { row: SelfAssessmentResult["metrics"][number]; first: boolean }) {
  const c = useTheme();
  const { metric, exercise, variant, value, vo2max, level, note } = row;
  const picked = metric === "upperBodyPush" || metric === "coreEndurance" ? variantLabels[variant] : undefined;
  const detail = numberText(value) + "\u00a0" + metricUnits[metric] + (picked ? " (" + picked.toLowerCase() + ")" : "") +
    (vo2max ? ", VO2max ước lượng " + numberText(vo2max) : "");
  return (
    <View style={[styles.metric, !first && { borderTopWidth: 1, borderColor: c.border }]}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: c.text }]}>{metricLabels[metric]}</Text>
          <Text style={[type.body, { color: c.text }]}>{exercise}: {detail}</Text>
        </View>
        <View style={styles.level}>
          {level && <LevelScale level={level} height={24} />}
          <Text style={[type.caption, { textAlign: "right", color: c.text }]}>{level ? levelLabels[level] : "Lưu làm mốc"}</Text>
        </View>
      </View>
      {!!note && <Text style={type.small}>{note}</Text>}
    </View>
  );
}

function References({ items }: { items: readonly string[] }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const Arrow = open ? ChevronUp : ChevronDown;
  if (!items.length) return null;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Nguồn tham khảo" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)} style={styles.disclosure}>
        <Text style={[type.label, { flex: 1, color: c.text }]}>Nguồn tham khảo</Text>
        <Arrow size={20} color={c.secondary} />
      </Pressable>
      {open && <View style={{ gap: 8 }}>{items.map(item => <Text key={item} style={type.small}>{item}</Text>)}</View>}
    </View>
  );
}

const views = [["training", "Tập luyện"], ["food", "Ăn và nghỉ"], ["body", "Cơ thể"]] as const;

type Props = { item: SelfAssessmentCompleted; state: SelfAssessment; latest: boolean; again: () => void; children: ReactNode };

export function Result({ item, state, latest, again, children }: Props) {
  const c = useTheme();
  const [view, setView] = useState<typeof views[number][0]>("training");
  const { level, metrics, plan, cautions, insights, references } = item.result;
  const date = shortDate.format(new Date(item.completedAt));
  const unrated = !!plan && !level;
  return (
    <>
      <View style={styles.hero}>
        <Sheet ink style={styles.panel}>
          <Text style={[type.body, { color: c.silver }]}>Kết quả ngày {date}</Text>
          {plan ? (
            <View style={styles.score}>
              <View style={{ flexShrink: 1 }}>
                {level && <Text style={[type.body, { color: c.white }]}>Mức thể lực tổng</Text>}
                <Text accessibilityRole="header" style={[type.screen, { color: c.white }]}>
                  {level ? levelLabels[level] : "Chưa đủ dữ liệu để xếp mức"}
                </Text>
              </View>
              {level && <LevelScale ink level={level} height={56} />}
            </View>
          ) : (
            <Text accessibilityRole="header" style={[type.title, { color: c.white }]}>Bạn nên đi khám trước khi tập</Text>
          )}
          {unrated && (
            <Text style={[type.body, { color: c.silver }]}>
              Các bài bạn làm chưa có bảng chuẩn hợp với độ tuổi hoặc giới tính nên được lưu làm mốc so sánh. Gợi ý bên dưới dựa trên hồ sơ của bạn.
            </Text>
          )}
        </Sheet>
      </View>
      <Sheet one flat style={{ gap: 24 }}>
        {!state.canWrite && (
          <Text style={type.body}>Gói HT Fitness+ không còn hiệu lực nên bạn chỉ xem lại được kết quả.</Text>
        )}
        {cautions.length > 0 && (
          <View style={[styles.cautions, { backgroundColor: c.warningBg }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <TriangleAlert size={22} color={c.warning} />
              <Text accessibilityRole="header" style={[type.label, { flex: 1, color: c.text }]}>Lưu ý an toàn</Text>
            </View>
            {cautions.map(text => <Text key={text} style={[type.body, { color: c.text }]}>{text}</Text>)}
          </View>
        )}
        {metrics.length > 0 && (
          <View>
            <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Kết quả từng bài</Text>
            {metrics.map((row, index) => <MetricRow key={row.metric} row={row} first={!index} />)}
          </View>
        )}
        {plan && (
          <>
            <View style={{ gap: 12 }}>
              <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Gợi ý cho bạn</Text>
              <Segments label="Nhóm gợi ý" options={views} value={view} onChange={setView} />
            </View>
            {view === "training" && <TrainingPlan plan={plan} />}
            {view === "food" && <FoodPlan plan={plan} />}
          </>
        )}
        {(!plan || view === "body") && (
          <>
            <Insights items={insights} />
            <References items={references} />
          </>
        )}
        {latest && (
          <View style={{ gap: 12 }}>
            {!state.draft && (
              <Text style={type.body}>
                {state.retestEarly
                  ? "Nên làm lại sau " + state.retestDays + " ngày" +
                    (state.retestAt ? ", từ " + shortDate.format(new Date(state.retestAt)) : "") + ", để so sánh tiến bộ."
                  : "Đã đến lúc làm lại để so sánh tiến bộ của bạn."}
              </Text>
            )}
            {state.canWrite && <Action big tone={state.draft || !state.retestEarly ? "primary" : "secondary"}
              label={state.draft ? "Làm tiếp bản đang dở" : "Làm lại đánh giá"} onPress={again} />}
          </View>
        )}
        {children}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  panel: { padding: 20, borderRadius: 24, gap: 8 },
  score: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 16 },
  metric: { gap: 6, paddingVertical: 14 },
  level: { alignItems: "flex-end", gap: 4, maxWidth: "36%" },
  cautions: { borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  disclosure: { minHeight: 48, flexDirection: "row", gap: 8, alignItems: "center" },
});
