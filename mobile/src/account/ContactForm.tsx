import { contactRequest, type Contact, type ContactRequest } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, View, type TextInputProps } from "react-native";
import { keptMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { Problem } from "../ui/Notice";

const fields: { key: keyof Contact; label: string; error: string; input: TextInputProps }[] = [
  { key: "name", label: "Họ và tên", error: "Nhập tên từ 1 đến 80 ký tự.", input: { maxLength: 80, autoComplete: "name", textContentType: "name" } },
  { key: "phone", label: "Số điện thoại", error: "Nhập số điện thoại từ 8 đến 15 chữ số, hoặc để trống.",
    input: { maxLength: 20, keyboardType: "phone-pad", autoComplete: "tel", textContentType: "telephoneNumber", placeholder: "Chưa có" } },
  { key: "address", label: "Địa chỉ", error: "Địa chỉ tối đa 200 ký tự, viết trên một dòng.",
    input: { maxLength: 200, autoComplete: "street-address", textContentType: "fullStreetAddress", placeholder: "Chưa có" } },
];
const tidy = (value: string) => value.trim().replace(/\s+/g, " ");

function Fields({ saved }: { saved: Contact }) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const offline = useOffline();
  const [form, setForm] = useState(saved);
  const [checked, setChecked] = useState(false);
  const sending = useRef(false);
  // Chỉ gửi mục đã sửa, nên số cũ chưa đúng định dạng không chặn việc đổi tên.
  const changes = Object.fromEntries(fields.filter(({ key }) => tidy(form[key]) !== tidy(saved[key]))
    .map(({ key }) => [key, tidy(form[key])])) as ContactRequest;
  const invalid = fields.filter(({ key }) => changes[key] !== undefined && !contactRequest.safeParse({ [key]: changes[key] }).success);
  const save = useMutation({
    mutationFn: (input: ContactRequest) => session.changeContact(input),
    onSuccess: contact => {
      cache.setQueryData(["contact", profile.id], contact);
      setForm(contact);
    },
    onSettled: () => { sending.current = false; },
  });
  function send() {
    setChecked(true);
    if (sending.current || offline || invalid.length) return;
    sending.current = true;
    save.mutate(changes);
  }
  return (
    <>
      {fields.map(({ key, label, error, input }) => {
        const wrong = checked && invalid.some(item => item.key === key);
        return (
          <View key={key} style={{ gap: 4 }}>
            <Input {...input} label={label} value={form[key]} wrong={wrong} editable={!save.isPending} onChangeText={text => {
              setForm({ ...form, [key]: text });
              if (!save.isIdle) save.reset();
            }} />
            <Problem>{wrong && error}</Problem>
          </View>
        );
      })}
      {!!profile.email && (
        <View style={{ gap: 4 }}>
          <Text style={type.label}>Email đăng nhập</Text>
          <Text style={type.body} selectable>{profile.email}</Text>
          <Text style={type.small}>Email gắn với tài khoản đăng nhập nên không đổi được ở đây.</Text>
        </View>
      )}
      {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để lưu.</Notice>}
      {save.error && <Notice>{keptMessage(save.error, "lưu")}</Notice>}
      {save.isSuccess && <Notice success>Đã lưu thông tin.</Notice>}
      <Action big tone="primary" label="Lưu thông tin" busy={save.isPending} disabled={offline || !Object.keys(changes).length} onPress={send} />
    </>
  );
}

export function ContactForm() {
  const { session, profile } = useMember();
  const query = useQuery({ ...sessionRead, queryKey: ["contact", profile.id], queryFn: session.contact, refetchOnWindowFocus: false });
  const saved = readable(query);
  return (
    <View style={styles.body}>
      <ReadStatus query={query} loading="Đang tải thông tin…" />
      {saved && <Fields saved={saved} />}
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: 20, paddingHorizontal: 20, paddingTop: 8 } });
