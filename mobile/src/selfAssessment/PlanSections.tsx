import type { SelfAssessmentPlan, SelfAssessmentResult } from "@htcoaching/contracts";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { numberText } from "../journal/numbers";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { insightLabels, intensities, levelLabels, metricLabels, trainingGroups } from "./labels";

type Range = { min: number; max: number };
const span = ({ min, max }: Range, unit = "") => [min, max].map(numberText).join("–") + (unit && "\u00a0" + unit);

export function Block({ title, children }: { title: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={[type.heading, { color: c.text }]}>{title}</Text>
      {children}
    </View>
  );
}

function Rows({ rows }: { rows: readonly (readonly [string, string])[] }) {
  const c = useTheme();
  return (
    <View style={[styles.rows, { backgroundColor: c.muted }]}>
      {rows.map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={label + ": " + value} style={styles.row}>
          <Text style={[type.body, { flexShrink: 1, color: c.secondary }]}>{label}</Text>
          <Text style={[type.label, { flexShrink: 1, color: c.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Lines({ items }: { items: readonly string[] }) {
  const c = useTheme();
  return items.map(item => (
    <View key={item} style={{ flexDirection: "row", gap: 10 }}>
      <View style={[styles.dot, { backgroundColor: c.brand }]} />
      <Text style={[type.body, { flex: 1, color: c.text }]}>{item}</Text>
    </View>
  ));
}

export function TrainingPlan({ plan }: { plan: SelfAssessmentPlan }) {
  const c = useTheme();
  return (
    <>
      <Block title="Giai đoạn bắt đầu">
        <Text style={[type.label, { color: c.text }]}>{plan.phase}</Text>
        <Lines items={plan.reasons} />
        <Text style={type.small}>Nhóm của bạn: {trainingGroups[plan.trainingStatus]}</Text>
      </Block>
      <Block title="Lịch tập trong tuần">
        <Rows rows={[
          ["Số buổi gợi ý", plan.daysPerWeek + "\u00a0buổi"], ["Khoảng phù hợp", span(plan.daysRange, "buổi")], ["Cách chia buổi", plan.split],
        ]} />
        <Lines items={plan.sessionTips} />
      </Block>
      <Block title="Tập sức mạnh">
        <Rows rows={[
          ["Số hiệp mỗi bài (sets)", span(plan.sets)], ["Số lần mỗi hiệp (reps)", span(plan.reps)],
          ["Số lần còn dư (RIR)", span(plan.rir)], ["Nghỉ giữa hiệp", span(plan.restSeconds, "giây")],
          ["Tổng hiệp mỗi nhóm cơ trong tuần", span(plan.weeklySets)],
        ]} />
      </Block>
      <Block title="Tim phổi">
        <Rows rows={[
          ["Thời lượng mỗi tuần", span(plan.cardioMinutes, "phút")], ["Cường độ", intensities[plan.cardioIntensity]],
          ...(plan.heartRate ? [
            ["Nhịp tim vừa", span(plan.heartRate.moderate, "lần/phút")], ["Nhịp tim mạnh", span(plan.heartRate.vigorous, "lần/phút")],
          ] as const : []),
        ]} />
        <Text style={type.body}>{plan.cardioNote}</Text>
      </Block>
      {plan.focus.length > 0 && (
        <Block title="Nhóm nên ưu tiên">
          {plan.focus.map(({ metric, level, exercises }) => (
            <View key={metric} style={[styles.focus, { backgroundColor: c.muted }]}>
              <Text style={[type.label, { color: c.text }]}>{metricLabels[metric]}</Text>
              <Text style={type.small}>{level ? levelLabels[level] : "Chưa xếp mức"}</Text>
              <Text style={[type.body, { color: c.text }]}>{exercises.join(", ")}</Text>
            </View>
          ))}
          <Action label="Mở thư viện bài tập" onPress={() => router.push("/exercises")} />
        </Block>
      )}
    </>
  );
}

export function FoodPlan({ plan }: { plan: SelfAssessmentPlan }) {
  const c = useTheme();
  return (
    <>
      <Block title="Dinh dưỡng">
        <Rows rows={[
          ["Đạm theo cân nặng", span(plan.proteinPerKg, "g/kg")],
          ...(plan.proteinPerDay ? [["Đạm mỗi ngày", span(plan.proteinPerDay, "g")]] as const : []),
        ]} />
        <Text style={[type.body, { color: c.text }]}>{plan.energy}</Text>
        <Lines items={plan.nutritionCautions} />
        <View style={styles.actions}>
          <Action label="Tính TDEE" style={{ flexGrow: 1 }} onPress={() => router.push("/tdee")} />
          <Action label="Tạo thực đơn" style={{ flexGrow: 1 }} onPress={() => router.push("/meal-builder")} />
        </View>
      </Block>
      <Block title="Hồi phục và vận động hằng ngày">
        <Rows rows={[
          ["Giấc ngủ mỗi đêm", span(plan.sleepHours, "giờ")],
          ["Bước chân mỗi ngày", amount(plan.steps.min) + "–" + amount(plan.steps.max)],
        ]} />
        <Lines items={plan.recoveryNotes} />
      </Block>
    </>
  );
}

export function Insights({ items }: { items: SelfAssessmentResult["insights"] }) {
  const c = useTheme();
  if (!items.length) return null;
  return (
    <Block title="Chỉ số cơ thể">
      {items.map(({ key, label, value, status, message }) => {
        const fine = status === "normal";
        return (
          <View key={key} style={[styles.focus, { backgroundColor: c.muted }]}>
            <View style={styles.head}>
              <Text style={[type.label, { flexShrink: 1, color: c.text }]}>{label}: {numberText(value)}{key === "waist" ? "\u00a0cm" : ""}</Text>
              <Text style={[type.caption, styles.badge, {
                color: fine ? c.success : c.warning, backgroundColor: fine ? c.successBg : c.warningBg,
              }]}>{insightLabels[status]}</Text>
            </View>
            <Text style={[type.body, { color: c.text }]}>{message}</Text>
          </View>
        );
      })}
      <Text style={type.small}>Các chỉ số chỉ mang tính tham khảo, không phải chẩn đoán y khoa.</Text>
    </Block>
  );
}

const styles = StyleSheet.create({
  rows: { borderRadius: 18, paddingVertical: 6, paddingHorizontal: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16, paddingVertical: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  focus: { borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  badge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, overflow: "hidden" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
