import { contractTermsRequest } from "@htcoaching/contracts";
import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { DateField } from "../../contracts/DateField";
import { digits, endAfter, groupDigits, money } from "../../contracts/labels";
import { type, useTheme } from "../../theme";
import { shiftDateKey } from "../../ui/dates";
import { Chip, Input } from "../../ui/Inputs";
import { Problem } from "../../ui/Notice";
import { Text } from "../../ui/Text";
import { useVietnamToday } from "../../ui/useVietnamToday";
import { useKept } from "../formWork";
import { SessionCount } from "../PackageFields";
import { packageLabel } from "../packageLabels";
import { PartFrame, usePartSave, type PartProps } from "./PartForm";

const lengths = [1, 2, 3, 6];
const messages: Record<string, string> = {
  sessions: "Số buổi cần từ 1 đến 10000.", pricePerSession: "Vui lòng nhập giá mỗi buổi.", totalAmount: "Vui lòng nhập tổng tiền.",
  startDate: "Vui lòng chọn ngày bắt đầu.", endDate: "Vui lòng chọn ngày kết thúc.",
};
const text = (value: number | null) => value ? String(value) : "";

export function TermsForm({ contract, close, reopen }: PartProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const today = useVietnamToday();
  const form = usePartSave({ contract, close });
  const { terms } = contract;
  const [initial] = useState(() => ({
    sessions: text(terms.sessions), pricePerSession: text(terms.pricePerSession), totalAmount: text(terms.totalAmount),
    startDate: terms.startDate ?? today, endDate: terms.endDate ?? "",
  }));
  const [values, setValues] = useKept("terms", initial);
  const [checked, setChecked] = useKept("checked", false);
  const { sessions, pricePerSession, totalAmount, startDate, endDate } = values;
  const product = Number(digits(sessions)) * Number(pricePerSession);
  const months = lengths.find(length => endDate && endAfter(startDate, length) === endDate);
  const number = (value: string) => /^\d+$/.test(value) ? Number(value) : 0;
  const input = contractTermsRequest.safeParse({
    sessions: number(sessions), pricePerSession: number(pricePerSession), totalAmount: number(totalAmount), startDate, endDate,
  });
  const problems: Record<string, string> = !checked || input.success ? {}
    // Ngày còn trống thì báo thiếu ngày, không báo sai thứ tự: lỗi của từng ô nằm trước lỗi so hai ngày.
    : Object.fromEntries([...input.error.issues].reverse().map(({ path }) => path.length ? [String(path[0]), messages[String(path[0])]!]
      : ["endDate", "Ngày kết thúc phải sau ngày bắt đầu."]));

  function change(part: Partial<typeof values>) {
    form.reset();
    setValues(old => {
      const next = { ...old, ...part };
      // Đổi số buổi hoặc giá thì tính lại tổng, sau đó HLV vẫn sửa tay được.
      if (part.totalAmount === undefined && (part.sessions !== undefined || part.pricePerSession !== undefined)) {
        next.totalAmount = text(Number(digits(next.sessions)) * Number(next.pricePerSession));
      }
      return next;
    });
  }
  const amountField = (key: "pricePerSession" | "totalAmount", label: string) => (
    <>
      <Input label={label} value={groupDigits(values[key])} wrong={!!problems[key]} editable={!form.busy} keyboardType="number-pad" maxLength={15}
        placeholder="0" onChangeText={value => change({ [key]: digits(value) })} trailing={<Text style={[type.body, { color: c.secondary }]}>đ</Text>} />
      <Problem>{problems[key]}</Problem>
    </>
  );
  const dates = { today, disabled: form.busy, max: shiftDateKey(today, 5 * 365) };
  return (
    <PartFrame title="Gói và giá" form={form} changed={JSON.stringify(values) !== JSON.stringify(initial)} problems={Object.keys(problems).length}
      close={close} reopen={reopen} onSave={() => {
        setChecked(true);
        if (input.success) form.submit({ terms: input.data });
      }}>
      <View style={styles.package}>
        <Text style={[type.body, { color: c.secondary }]}>Gói tập</Text>
        <Text style={[type.label, { fontSize: 15 }]}>{packageLabel(terms.packageName)}</Text>
      </View>
      <SessionCount plain value={sessions} disabled={form.busy} problem={problems.sessions} onChange={value => change({ sessions: value })} />
      <View style={{ gap: 4 }}>{amountField("pricePerSession", "Giá mỗi buổi")}</View>
      <View style={{ gap: 4 }}>
        {amountField("totalAmount", "Tổng tiền")}
        {product > 0 && !problems.totalAmount && (
          <Text style={type.small}>
            {(product === Number(totalAmount) ? "Tự tính: " : "Bạn đã sửa tay. Tính ra " + money(product) + " cho ") +
              Number(digits(sessions)) + " buổi nhân " + money(Number(pricePerSession)) + "."}
          </Text>
        )}
      </View>
      <DateField {...dates} label="Ngày bắt đầu" value={startDate} min={shiftDateKey(today, -365)} problem={problems.startDate}
        onChange={day => change({ startDate: day, ...(months && { endDate: endAfter(day, months) }) })} />
      <DateField {...dates} label="Ngày kết thúc" value={endDate} min={startDate} problem={problems.endDate} onChange={day => change({ endDate: day })} />
      <View accessibilityRole="radiogroup" accessibilityLabel="Thời gian của gói" style={styles.chips}>
        {lengths.map(length => (
          <Chip key={length} soft label={length + " tháng"} selected={months === length} disabled={form.busy}
            style={{ flexGrow: 1, paddingHorizontal: 8, ...(width / fontScale < 350 && { flexBasis: "40%" }) }}
            onPress={() => change({ endDate: endAfter(startDate, length) })} />
        ))}
      </View>
    </PartFrame>
  );
}

const styles = StyleSheet.create({
  package: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
