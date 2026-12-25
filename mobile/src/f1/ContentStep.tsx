import { f1StageLimits } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { LoadFailure } from "../ui/LoadFailure";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { contentParts, same, systemContent } from "./designForm";
import type { DesignStepProps } from "./StageDesignSteps";

const { rows: maxRows, row: maxRow, text: maxText } = f1StageLimits;

function LineList({ title, items, disabled, change }: { title: string; items: string[]; disabled: boolean; change: (items: string[]) => void }) {
  const c = useTheme();
  const [added, setAdded] = useState(-1);
  const name = title.toLowerCase();
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[type.heading, { color: c.text }]}>{title}</Text>
        <Text style={type.small}>{items.length} trên {maxRows} dòng</Text>
      </View>
      {items.map((item, index) => (
        <Input key={index} hideLabel label={title + ", dòng " + (index + 1)} value={item} maxLength={maxRow} multiline submitBehavior="blurAndSubmit"
          autoFocus={index === added} editable={!disabled} style={{ minHeight: 49, textAlignVertical: "center" }} boxStyle={{ paddingRight: 2 }}
          onChangeText={text => change(items.map((old, at) => at === index ? text : old))} trailing={(
            <IconButton label={"Bỏ dòng " + (index + 1) + " của " + name} disabled={disabled} style={{ backgroundColor: "transparent" }}
              onPress={() => { setAdded(-1); change(items.filter((_, at) => at !== index)); }}>
              <X size={18} color={c.secondary} />
            </IconButton>
          )} />
      ))}
      {items.length < maxRows && (
        <Action tone="link" label="Thêm dòng" accessibilityLabel={"Thêm dòng cho " + name} disabled={disabled} icon={<Plus size={18} color={disabled ? c.secondary : c.primary} />}
          style={{ alignSelf: "flex-start" }} onPress={() => { setAdded(items.length); change([...items, ""]); }} />
      )}
    </View>
  );
}

export function ContentStep({ work: { values, filled }, disabled, suggestion, change }: DesignStepProps) {
  const c = useTheme();
  const [asking, setAsking] = useState(false);
  const { data, error, isFetching, refetch } = suggestion;
  const system = data && systemContent(data);
  const using = !!system && contentParts.every(key => same(values[key], system[key]));
  // Chỉ hỏi lại khi có phần HLV tự viết sắp bị thay.
  const typed = contentParts.some(key => values[key].length > 0 && !same(values[key], filled?.[key]));
  function use() {
    setAsking(false);
    if (system) change(system);
  }
  return (
    <>
      {!system && error ? (
        <LoadFailure part error={error} title="Chưa tải được gợi ý của hệ thống" busy={isFetching} retry={() => { void refetch(); }} />
      ) : (
        <View style={[styles.hint, { backgroundColor: c.muted }]}>
          <Text style={[type.body, { flexGrow: 1, flexShrink: 1, flexBasis: 150, color: c.text }]} accessibilityLiveRegion="polite">
            {using ? "Đã điền sẵn gợi ý của hệ thống, sửa thoải mái." : system ? "Hệ thống có sẵn gợi ý cho giai đoạn này." : "Đang tải gợi ý của hệ thống…"}
          </Text>
          {system && !using && <Action small label="Dùng gợi ý" disabled={disabled} style={[styles.use, { backgroundColor: c.surface }]} onPress={() => typed ? setAsking(true) : use()} />}
        </View>
      )}
      <LineList title="Trọng tâm chính" items={values.focus} disabled={disabled} change={focus => change({ focus })} />
      <LineList title="Thay đổi có thể thấy" items={values.changes} disabled={disabled} change={changes => change({ changes })} />
      <LineList title="Khi nào nên chuyển tiếp" items={values.exit} disabled={disabled} change={exit => change({ exit })} />
      <Input label="Vì sao xếp như vậy" value={values.reason} maxLength={maxText} multiline editable={!disabled} onChangeText={reason => change({ reason })} />
      {asking && (
        <ConfirmSheet title="Thay bằng gợi ý của hệ thống?" text="Trọng tâm, thay đổi, khi nào chuyển tiếp và lý do bạn đang viết sẽ được thay hết."
          confirm="Dùng gợi ý" cancel="Giữ của tôi" close={() => setAsking(false)} onConfirm={use} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 12 },
  hint: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  use: { minHeight: 48 },
});
