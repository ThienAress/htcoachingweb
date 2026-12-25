import { contractClientRequest, contractCoachRequest } from "@htcoaching/contracts";
import { useState } from "react";
import { View, type TextInputProps } from "react-native";
import { type } from "../../theme";
import { Problem } from "../../ui/Notice";
import { Input } from "../../ui/Inputs";
import { Text } from "../../ui/Text";
import { useKept } from "../formWork";
import { PartFrame, usePartSave, type PartProps } from "./PartForm";

type Field = "name" | "birthYear" | "address" | "phone" | "email";
type Side = Record<Field, string>;
const labels: Record<Field, string> = {
  name: "Họ và tên", birthYear: "Năm sinh", address: "Địa chỉ", phone: "Số điện thoại", email: "Email",
};
const wrong: Record<Field, string> = {
  name: "Tên quá dài.", birthYear: "Năm sinh gồm 4 chữ số, ví dụ 1995.", address: "Địa chỉ quá dài.",
  phone: "Số điện thoại cần 10 chữ số, ví dụ 0912345678.", email: "Email chưa đúng, ví dụ ten@gmail.com.",
};
const inputs: Record<Field, TextInputProps> = {
  name: { maxLength: 100, autoCapitalize: "words" }, birthYear: { maxLength: 4, keyboardType: "number-pad", placeholder: "Ví dụ: 1995" },
  address: { maxLength: 300 }, phone: { maxLength: 20, keyboardType: "phone-pad", placeholder: "0912345678" },
  email: { maxLength: 254, keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false, placeholder: "ten@gmail.com" },
};
const clean = (side: Side) => ({ ...side, phone: side.phone.replace(/[\s.-]/g, "") });

export function PartiesForm({ contract, close, reopen }: PartProps) {
  const form = usePartSave({ contract, close });
  const [initial] = useState(() => ({ coach: contract.coach as Side, client: { ...contract.client, birthYear: "", address: "" } as Side }));
  const [values, setValues] = useKept("parties", initial);
  const [checked, setChecked] = useKept("checked", false);
  const coach = contractCoachRequest.safeParse(clean(values.coach));
  const { name, phone, email } = clean(values.client);
  const client = contractClientRequest.safeParse({ name, phone, email });
  const missing = (result: typeof coach | typeof client) => new Set(checked ? result.error?.issues.map(({ path }) => String(path[0])) : []);
  const problems = { coach: missing(coach), client: missing(client) };

  const group = (side: "coach" | "client", title: string, names: Field[]) => (
    <View style={{ gap: 16 }}>
      <Text accessibilityRole="header" style={type.title}>{title}</Text>
      {names.map(field => {
        const label = labels[field];
        const value = values[side][field];
        const problem = problems[side].has(field) && (value.trim() ? wrong[field] : "Vui lòng nhập " + label.toLowerCase() + ".");
        return (
          <View key={field} style={{ gap: 4 }}>
            <Input label={label} accessibilityLabel={label + (side === "coach" ? " của bạn" : " của khách")} value={value} wrong={!!problem}
              editable={!form.busy} onChangeText={text => {
                form.reset();
                setValues(old => ({ ...old, [side]: { ...old[side], [field]: text } }));
              }} {...inputs[field]} />
            <Problem>{problem}</Problem>
          </View>
        );
      })}
    </View>
  );
  return (
    <PartFrame title="Thông tin hai bên" form={form} gap={30} changed={JSON.stringify(values) !== JSON.stringify(initial)}
      problems={problems.coach.size + problems.client.size} close={close} reopen={reopen} onSave={() => {
        setChecked(true);
        if (coach.success && client.success) form.submit({ coach: coach.data, client: client.data });
      }}>
      {group("coach", "Bên A, huấn luyện viên", ["name", "birthYear", "address", "phone", "email"])}
      {group("client", "Bên B, khách hàng", ["name", "phone", "email"])}
    </PartFrame>
  );
}
