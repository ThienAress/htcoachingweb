import { f1CustomerRequest, type F1Customer } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, keptMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { numberValue } from "../journal/numbers";
import { Choices, Problem } from "../selfAssessment/Fields";
import { Action, Notice, Page } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Header, Sheet } from "../ui/Surfaces";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { genders } from "./labels";
import { useF1List } from "./queries";
import { useF1Work, type NewCustomer } from "./work";

const messages: Record<keyof NewCustomer, string> = {
  fullName: "Họ và tên cần từ 8 đến 20 ký tự.", age: "Tuổi cần từ 1 đến 100.", gender: "Vui lòng chọn giới tính.",
  occupation: "Vui lòng nhập nghề nghiệp, tối đa 20 ký tự.", phone: "Số điện thoại cần đúng 10 chữ số.",
  email: "Email cần là địa chỉ Gmail, ví dụ ten@gmail.com.",
};
const fields = [
  ["fullName", "Họ và tên", { maxLength: 20, autoCapitalize: "words" }],
  ["age", "Tuổi", { maxLength: 3, keyboardType: "number-pad" }],
  ["gender", "Giới tính", {}],
  ["occupation", "Nghề nghiệp", { maxLength: 20 }],
  ["phone", "Số điện thoại", { maxLength: 10, keyboardType: "phone-pad" }],
  ["email", "Email", { maxLength: 120, keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false, placeholder: "ten@gmail.com" }],
] as const;

export const emptyCustomer: NewCustomer = { fullName: "", age: "", gender: null, occupation: "", phone: "", email: "" };

export function CreateForm({ values, close, created }: {
  values: NewCustomer; close: () => void; created: (customer: { id: string; name: string }, again: boolean) => void;
}) {
  const { session: { f1Customers } } = useMember();
  const { work: { sent }, setWork } = useF1Work();
  const offline = useOffline();
  const list = useF1List();
  const [checked, setChecked] = useState(false);
  const [asking, setAsking] = useState(false);
  const active = useRef(false);

  const input = f1CustomerRequest.safeParse({ ...values, age: numberValue(values.age, true) });
  const problems = !checked || input.success ? {}
    : Object.fromEntries(input.error.issues.map(({ path }) => [path[0], messages[path[0] as keyof NewCustomer]])) as Partial<NewCustomer>;
  const save = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const body = input.data!;
      if (sent) {
        const found = (await f1Customers.list()).find(({ id, name }) => !sent.known.includes(id) && name === sent.name);
        if (found) return { customer: found, again: true };
      }
      const known = sent?.known ?? (list.data ?? await f1Customers.list()).map(({ id }) => id);
      setWork({ sent: { name: body.fullName, known } });
      try {
        return { customer: await f1Customers.create(body), again: false };
      } catch (error) {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) setWork({ sent: undefined });
        throw error;
      }
    },
    onSuccess: ({ customer, again }: { customer: Pick<F1Customer, "id" | "name">; again: boolean }) => created(customer, again),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const disabled = save.isPending;

  function change(part: Partial<NewCustomer>) {
    save.reset();
    setWork({ form: { ...values, ...part } });
  }
  function submit() {
    if (active.current || offline) return;
    setChecked(true);
    if (!input.success) return;
    active.current = true;
    save.mutate();
  }
  function back() {
    if (disabled) return;
    if (Object.values(values).some(Boolean)) setAsking(true);
    else close();
  }
  const count = Object.keys(problems).length;
  return (
    <Page tab edge>
      <Header title="Thêm khách F1" backLabel="Danh sách khách F1" onBack={back} />
      <Sheet one flat style={{ gap: 20 }}>
        {fields.map(([key, label, props]) => key === "gender" ? (
          <Choices key={key} title={label} options={genders} value={values.gender} disabled={disabled} problem={problems.gender ?? undefined}
            onChange={gender => change({ gender })} />
        ) : (
          <View key={key} style={{ gap: 4 }}>
            <Input label={label} value={values[key]} wrong={!!problems[key]} editable={!disabled} onChangeText={text => change({ [key]: text })} {...props} />
            <Problem>{problems[key]}</Problem>
          </View>
        ))}
        <View style={{ gap: 12 }}>
          {save.error && <Notice>{keptMessage(save.error, "lưu")}</Notice>}
          {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {count > 0 && <TimeWarning>{"Còn " + count + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          <Action big tone="primary" label="Tạo khách" busy={disabled} disabled={offline} onPress={submit} />
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ thông tin đang nhập?" text="Khách này chưa được tạo." confirm="Bỏ" cancel="Nhập tiếp" danger
          close={() => setAsking(false)} onConfirm={close} />
      )}
    </Page>
  );
}
