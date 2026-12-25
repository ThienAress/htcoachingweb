import type { F1Assessment, F1Metric, F1Target, F1TestMode, F1Tier } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { View } from "react-native";
import { SheetTitle } from "../coach/SheetTitle";
import { numberText, numberValue } from "../journal/numbers";
import { NumberGrid, Problem } from "../selfAssessment/Fields";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input, Segments } from "../ui/Inputs";
import { BottomSheet, ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { emptyTest, type Targets, type TestDraft } from "./assessmentForm";
import { testModes, tiers } from "./assessmentLabels";

export function AddTest({ title, guide, chosen, add, close }: {
  title: string; guide: F1Assessment["guides"][F1Metric]; chosen: string[]; add: (test: TestDraft) => void; close: () => void;
}) {
  const c = useTheme();
  const [tier, setTier] = useState<F1Tier>("easy");
  const [own, setOwn] = useState("");
  const [problem, setProblem] = useState<string>();
  const taken = new Set(chosen.map(name => name.toLowerCase()));
  const names = guide[tier].filter(name => !taken.has(name.toLowerCase()));
  return (
    <BottomSheet label="Chọn bài test" close={close}>
      <SheetTitle title="Thêm bài test" hint={title} closeLabel="Đóng" onClose={close} />
      <Text style={[type.body, { color: c.text }]}>{guide.reason}</Text>
      <Segments label="Mức độ" options={tiers} value={tier} onChange={setTier} />
      <View style={{ borderRadius: 20, backgroundColor: c.muted }}>
        {names.map((name, index) => (
          <ListRow key={name} divider={index > 0} title={name} label={"Chọn " + name} trailing={<Plus size={20} color={c.primary} />}
            onPress={() => add(emptyTest(name, tier))} />
        ))}
        {!names.length && <ListRow title="Đã chọn hết bài của mức này." />}
      </View>
      <View style={{ gap: 8 }}>
        <Input label="Hoặc nhập bài riêng của bạn" placeholder="Ví dụ: Jump Squat 30s" value={own} maxLength={80} wrong={!!problem}
          onChangeText={text => { setOwn(text); setProblem(undefined); }} />
        <Problem>{problem}</Problem>
        <Action label="Thêm bài riêng" onPress={() => {
          const name = own.trim();
          if (!name) setProblem("Hãy nhập tên bài.");
          else if (taken.has(name.toLowerCase())) setProblem("Bài này đã có trong mục.");
          else add(emptyTest(name, null));
        }} />
      </View>
    </BottomSheet>
  );
}

const keys = ["setsMin", "setsMax", "valueMin", "valueMax"] as const;
type Key = (typeof keys)[number];
const field = (label: string, max: number, unit: string) => ({ label, min: 1, max, unit, integer: true });
const targetFields = (mode: F1TestMode): Record<Key, ReturnType<typeof field>> => {
  const [unit, max] = mode === "time" ? ["giây", 3600] as const : ["lần", 1000] as const;
  return {
    setsMin: field("Số hiệp từ", 20, "hiệp"), setsMax: field("Đến", 20, "hiệp"),
    valueMin: field("Mỗi hiệp từ", max, unit), valueMax: field("Đến", max, unit),
  };
};

function targetProblem(mode: F1TestMode, target: F1Target) {
  const fields = targetFields(mode);
  if (keys.some(key => !Number.isInteger(target[key]) || target[key] < 1 || target[key] > fields[key].max)) return "Nhập số nguyên từ 1 trở lên cho cả bốn ô.";
  return target.setsMin > target.setsMax || target.valueMin > target.valueMax ? "Số ở ô Từ không được lớn hơn ô Đến." : undefined;
}

export function EditTargets({ targets, save, close }: { targets: Targets; save: (targets: Targets) => void; close: () => void }) {
  const c = useTheme();
  const [draft, setDraft] = useState(() => Object.fromEntries(testModes.map(([mode]) => [
    mode, Object.fromEntries(keys.map(key => [key, numberText(targets[mode][key])])),
  ])) as Record<F1TestMode, Record<Key, string>>);
  const [checked, setChecked] = useState(false);
  const next = Object.fromEntries(testModes.map(([mode]) => [
    mode, Object.fromEntries(keys.map(key => [key, numberValue(draft[mode][key], true) ?? NaN])),
  ])) as Targets;
  return (
    <BottomSheet label="Sửa khối lượng chấm điểm" close={close}>
      <SheetTitle title="Khối lượng chấm điểm" closeLabel="Đóng" onClose={close}
        hint="Khách làm đủ mức cao nhất thì được 10 điểm. Các bài đã nhập sẽ được chấm lại." />
      {testModes.map(([mode, title]) => (
        <View key={mode} accessibilityLabel={"Khối lượng " + title.toLowerCase()} style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={[type.label, { color: c.text }]}>{title}</Text>
          <NumberGrid<Key> width={110} fields={targetFields(mode)} names={keys} form={{
            values: draft[mode], problems: {}, disabled: false, change: part => setDraft(old => ({ ...old, [mode]: { ...old[mode], ...part } })),
          }} />
          <Problem>{checked ? targetProblem(mode, next[mode]) : undefined}</Problem>
        </View>
      ))}
      <Action big tone="primary" label="Dùng khối lượng này" onPress={() => {
        if (testModes.some(([mode]) => targetProblem(mode, next[mode]))) setChecked(true);
        else save(next);
      }} />
    </BottomSheet>
  );
}
