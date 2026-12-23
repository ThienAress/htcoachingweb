import type { F1Metric, F1TestMode } from "@htcoaching/contracts";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { amount } from "../ui/Nutrition";
import { NumberGrid } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input, Segments } from "../ui/Inputs";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { AddTest, EditTargets } from "./TestSheets";
import {
  isResult, metricGrade, targetText, testFields, testNumbers, testProblems, testScore, testValues, topText,
  type AssessmentWork, type Targets, type TestDraft, type TestNumber,
} from "./assessmentForm";
import { metricLabels, ratings, testModes, tierLabels } from "./assessmentLabels";

function TestRow({ metric, test, targets, disabled, change, remove }: {
  metric: F1Metric; test: TestDraft; targets: Targets; disabled: boolean; change: (part: Partial<TestDraft>) => void; remove: () => void;
}) {
  const c = useTheme();
  const { name, tier, mode, notes } = test;
  const score = testScore(metric, test, targets);
  const names = testFields(metric, test);
  return (
    <View style={[styles.test, { borderColor: c.border }]}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: c.text }]}>{name}</Text>
          <Text style={type.small}>{tier ? tierLabels[tier] : "Bài riêng của bạn"}{score !== null && ", " + amount(score) + "/10 điểm"}</Text>
        </View>
        <IconButton label={"Bỏ bài " + name} disabled={disabled} onPress={remove} style={{ backgroundColor: "transparent" }}>
          <X size={20} color={c.secondary} />
        </IconButton>
      </View>
      {!isResult(metric) && (
        <Segments<F1TestMode | ""> label={"Cách ghi kết quả " + name} options={testModes} value={mode ?? ""} disabled={disabled}
          onChange={next => { if (next && next !== mode) change({ mode: next, value: "" }); }} />
      )}
      {names.length > 0 && (
        <NumberGrid<TestNumber> fields={testNumbers} names={names} form={{
          values: testValues(test), problems: testProblems(metric, test), disabled,
          change: part => {
            const [[key, value]] = Object.entries(part) as [[TestNumber, string]];
            change({ [isResult(metric) ? "result" : key === "sets" ? "sets" : "value"]: value });
          },
        }} />
      )}
      {mode && <Text style={type.small}>Đạt mức Tốt khi hoàn thành {topText(mode, targets[mode])}.</Text>}
      <Input label={"Ghi chú " + name} hideLabel placeholder="Ghi chú, ví dụ: lệch bên trái" value={notes} multiline maxLength={500} editable={!disabled}
        onChangeText={text => change({ notes: text })} />
    </View>
  );
}

/** Một mục đánh giá: tối đa ba bài test, hệ thống chấm điểm ngay khi có kết quả. */
export function TestCard({ work, metric, disabled, change }: {
  work: AssessmentWork; metric: F1Metric; disabled: boolean; change: (part: Partial<AssessmentWork["values"]["metrics"][F1Metric]>) => void;
}) {
  const c = useTheme();
  const [open, setOpen] = useState<"add" | "targets">();
  const { tests, targets } = work.values.metrics[metric];
  const { score, level } = metricGrade(work, metric);
  const close = () => setOpen(undefined);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={[type.heading, { color: c.text }]}>{metricLabels[metric]}</Text>
        {level && <WorkoutTag tone={ratings[level].tone} label={ratings[level].label + (score === null ? "" : ", " + amount(score) + "/10 điểm")} />}
        {level && !tests.length && <Text style={type.small}>Kết quả đã lưu trước đây. Thêm bài test nếu muốn cập nhật.</Text>}
      </View>
      {tests.map((test, index) => (
        <TestRow key={test.name} metric={metric} test={test} targets={targets} disabled={disabled}
          change={part => change({ tests: tests.map((item, at) => at === index ? { ...item, ...part } : item) })}
          remove={() => change({ tests: tests.filter(item => item !== test) })} />
      ))}
      {tests.length > 0 && !isResult(metric) && (
        <View style={[styles.targets, { backgroundColor: c.muted }]}>
          <View style={{ flex: 1 }}>
            <Text style={[type.caption, { color: c.text }]}>Khối lượng dùng để chấm điểm</Text>
            {testModes.map(([mode]) => <Text key={mode} style={type.small}>{targetText(mode, targets[mode])}</Text>)}
          </View>
          <IconButton label={"Sửa khối lượng " + metricLabels[metric]} disabled={disabled} onPress={() => setOpen("targets")}
            style={{ backgroundColor: "transparent" }}>
            <Pencil size={18} color={c.secondary} />
          </IconButton>
        </View>
      )}
      {tests.length < 3 ? (
        <Action label="Thêm bài test" accessibilityLabel={"Thêm bài test " + metricLabels[metric]} disabled={disabled}
          tone={tests.length ? "secondary" : "tint"} icon={<Plus size={18} color={disabled ? c.secondary : tests.length ? c.text : c.onTint} />}
          onPress={() => setOpen("add")} />
      ) : <Text style={type.small}>Đã đủ 3 bài. Bỏ bớt một bài để thêm bài khác.</Text>}
      {open === "add" && (
        <AddTest title={metricLabels[metric]} guide={work.sheet.guides[metric]} chosen={tests.map(({ name }) => name)} close={close}
          add={test => { change({ tests: [...tests, test] }); close(); }} />
      )}
      {open === "targets" && <EditTargets targets={targets} close={close} save={next => { change({ targets: next }); close(); }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  test: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  targets: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, paddingLeft: 14, paddingVertical: 8 },
});
