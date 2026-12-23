import type { CoachPlan } from "@htcoaching/contracts";
import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import type { PlanResult as Result } from "./planWork";

type Exercise = CoachPlan["sections"][number]["exercises"][number];
type Mark = Result["setsAssessment"];
const marks = { "": "chưa chấm", pass: "đạt", fail: "không đạt" };
const following: Record<Mark, Mark> = { "": "pass", pass: "fail", fail: "" };

/** Những chỉ tiêu HLV đã giao cho bài này. Bài chỉ có thời lượng thì không có gì để chấm. */
export function targets({ sets, reps, tempo }: Pick<Exercise, "sets" | "reps" | "tempo">) {
  return [
    { field: "setsAssessment", text: sets && sets + " sets" }, { field: "repsAssessment", text: reps && reps + " reps" },
    { field: "tempoAssessment", text: tempo && "Nhịp " + tempo },
  ].filter(item => item.text) as { field: "setsAssessment" | "repsAssessment" | "tempoAssessment"; text: string }[];
}

export const failed = (result: Result) =>
  [result.setsAssessment, result.repsAssessment, result.tempoAssessment].includes("fail");

function MarkPill({ text, mark, name, onPress, disabled }: {
  text: string; mark: Mark; name: string; onPress?: () => void; disabled: boolean;
}) {
  const c = useTheme();
  const [backgroundColor, color] = { "": [c.muted, c.text], pass: [c.successBg, c.success], fail: [c.dangerBg, c.danger] }[mark];
  const label = text + " của " + name + ", " + marks[mark];
  const content = (
    <>
      {mark === "pass" && <Check size={18} color={color} />}
      {mark === "fail" && <X size={18} color={color} />}
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </>
  );
  if (!onPress) return <View accessible accessibilityLabel={label} style={[styles.pill, { backgroundColor }]}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={"Chạm để đổi thành " + marks[following[mark]]}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.pill, { backgroundColor }, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

/** Kết quả một bài: chấm từng chỉ tiêu, tạ lớn nhất và ghi chú. Không có `change` thì chỉ xem. */
export function PlanResult({ exercise, result, change, disabled = false }: {
  exercise: Exercise; result: Result; change?: (part: Partial<Result>) => void; disabled?: boolean;
}) {
  const c = useTheme();
  const [noting, setNoting] = useState(false);
  const { name, duration, coachingTips } = exercise;
  const required = failed(result);
  const measures = targets(exercise);
  const weight = result.maxWeight.replace(".", ",");
  const writing = required || noting || !!result.failReason;
  return (
    <Sheet style={[styles.card, change && !writing && { paddingBottom: 6 }]}>
      <View>
        <Text style={[type.label, { color: c.text }]}>{name}</Text>
        {!!duration && <Text style={type.small}>Thời lượng {duration}</Text>}
        {!!coachingTips && <Text style={type.small}>{coachingTips}</Text>}
      </View>
      {measures.length > 0 && (
        <View style={styles.pills}>
          {measures.map(({ field, text }) => (
            <MarkPill key={field} text={text} name={name} mark={result[field]} disabled={disabled}
              onPress={change && (() => change({ [field]: following[result[field]] }))} />
          ))}
        </View>
      )}
      {!change && !!weight && <Text style={[type.body, { color: c.text }]}>Tạ lớn nhất: {/^[\d,]+$/.test(weight) ? weight + " kg" : weight}</Text>}
      {!change && !!result.failReason && <Text style={[type.body, { color: c.text }]}>{result.failReason}</Text>}
      {change && (
        <>
          {(measures.length > 0 || !!weight) && (
            <View style={styles.weight}>
              <Text style={[type.body, { flexGrow: 1, color: c.text }]}>Tạ lớn nhất (kg)</Text>
              <Input hideLabel label={"Tạ lớn nhất của " + name + ", kg"} value={weight} maxLength={7} keyboardType="decimal-pad"
                placeholder="0" editable={!disabled} containerStyle={{ width: 110 }}
                onChangeText={text => change({ maxWeight: text.replace(",", ".").replace(/[^\d.]/g, "") })} />
            </View>
          )}
          {writing ? (
            <Input label={required ? "Lý do không đạt" : "Ghi chú thêm"} accessibilityLabel={(required ? "Lý do không đạt của " : "Ghi chú thêm cho ") + name}
              value={result.failReason} maxLength={500} multiline numberOfLines={1} editable={!disabled} style={styles.note}
              placeholder={required ? "Cần ghi để hoàn thành" : "Không bắt buộc"}
              boxStyle={required && !result.failReason.trim() && { borderColor: c.danger }}
              onChangeText={failReason => change({ failReason })} />
          ) : (
            <Action small tone="link" label="Thêm ghi chú" accessibilityLabel={"Thêm ghi chú cho " + name} disabled={disabled}
              style={{ alignSelf: "flex-start", marginTop: -8 }} onPress={() => setNoting(true)} />
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { minHeight: 48, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  pillText: { fontFamily: font.semibold, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  weight: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  note: { minHeight: 50, paddingVertical: 13, textAlignVertical: "center" },
});
