import { contractSectionsRequest, type CoachContract } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type, useTheme } from "../../theme";
import { Action, Page } from "../../ui/controls";
import { Input } from "../../ui/Inputs";
import { Problem } from "../../ui/Notice";
import { Header, IconButton, ListRow, Sheet } from "../../ui/Surfaces";
import { Text } from "../../ui/Text";
import { ConfirmSheet } from "../ConfirmSheet";
import { useKept } from "../formWork";
import { PartFrame, usePartSave, type PartProps } from "./PartForm";

const most = { sections: 40, items: 60 };

export function RulesList({ contract, back, edit }: { contract: CoachContract; back: () => void; edit: (index?: number) => void }) {
  const c = useTheme();
  const { sections } = contract;
  return (
    <Page tab edge>
      <Header title="Nội quy" backLabel="Quay lại hợp đồng" onBack={back} />
      <Sheet one flat style={{ gap: 20 }}>
        <View>
          {sections.map(({ title, content, items }, index) => (
            <ListRow key={index} flat divider={index > 0} title={title} label={"Sửa mục " + title}
              hint={items.length ? items.length + " điều khoản" : content} onPress={() => edit(index)} />
          ))}
        </View>
        {sections.length < most.sections && <Action big label="Thêm mục" icon={<Plus size={20} color={c.text} />} onPress={() => edit()} />}
      </Sheet>
    </Page>
  );
}

/** `index` bỏ trống là thêm mục mới. Máy chủ lưu cả bảng nội quy mỗi lần nên không bao giờ mất mục khác. */
export function SectionForm({ contract, close, reopen, index }: PartProps & { index?: number }) {
  const c = useTheme();
  const form = usePartSave({ contract, close });
  const { sections } = contract;
  const section = index === undefined ? undefined : sections[index];
  const [initial] = useState(() => section ?? { title: "", content: "", items: [""] });
  const [values, setValues] = useKept("section", initial);
  const [checked, setChecked] = useKept("checked", false);
  const [removing, setRemoving] = useState(false);
  const { title, content, items } = values;
  const saved = { title: title.trim(), content: content.trim(), items: items.map(item => item.trim()).filter(Boolean) };
  const at = index ?? sections.length;
  const next = [...sections.slice(0, at), saved, ...sections.slice(at + 1)];
  const empty = checked && !saved.content && !saved.items.length;
  const problems = [checked && !saved.title, empty].filter(Boolean).length;

  function change(part: Partial<typeof values>) {
    form.reset();
    setValues(old => ({ ...old, ...part }));
  }
  return (
    <PartFrame title={section ? "Sửa mục " + (at + 1) : "Thêm mục"} backLabel="Quay lại nội quy" form={form} gap={24} problems={problems}
      changed={JSON.stringify(values) !== JSON.stringify(initial)} close={close} reopen={reopen} onSave={() => {
        setChecked(true);
        const input = contractSectionsRequest.safeParse(next);
        if (saved.title && input.success) form.submit({ sections: input.data });
      }} extra={section && sections.length > 1 && (
        <Action big tone="danger" label="Xóa mục này" disabled={form.busy || form.offline} style={{ backgroundColor: "transparent" }} onPress={() => setRemoving(true)} />
      )}>
      <View style={{ gap: 4 }}>
        <Input label="Tiêu đề" value={title} maxLength={300} editable={!form.busy} wrong={checked && !saved.title} multiline style={styles.short}
          placeholder={"Ví dụ: " + (at + 1) + ". Bảo lưu buổi tập"} onChangeText={text => change({ title: text })} />
        <Problem>{checked && !saved.title && "Vui lòng nhập tiêu đề."}</Problem>
      </View>
      {!!initial.content && (
        <Input label="Nội dung" value={content} maxLength={10000} editable={!form.busy} multiline onChangeText={text => change({ content: text })} />
      )}
      <View style={{ gap: 12 }}>
        <Text style={[type.label, { color: c.text }]}>Các điều khoản</Text>
        {items.map((item, row) => (
          <View key={row} style={styles.item}>
            <Input hideLabel label={"Điều khoản " + (row + 1)} value={item} maxLength={5000} editable={!form.busy} multiline wrong={empty}
              containerStyle={{ flex: 1 }} onChangeText={text => change({ items: items.map((old, i) => i === row ? text : old) })} />
            <IconButton label={"Xóa điều khoản " + (row + 1)} disabled={form.busy} style={{ backgroundColor: "transparent" }}
              onPress={() => change({ items: items.filter((_, i) => i !== row) })}>
              <Trash2 size={20} color={c.danger} />
            </IconButton>
          </View>
        ))}
        <Problem>{empty && "Vui lòng nhập ít nhất một điều khoản."}</Problem>
        {items.length < most.items && <Action label="Thêm điều khoản" disabled={form.busy} icon={<Plus size={20} color={c.text} />}
          onPress={() => change({ items: [...items, ""] })} />}
      </View>
      {removing && (
        <ConfirmSheet title="Xóa mục này?" text={title.trim() || undefined} confirm="Xóa" cancel="Giữ lại" danger close={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false);
            form.submit({ sections: sections.filter((_, i) => i !== index) });
          }} />
      )}
    </PartFrame>
  );
}

const styles = StyleSheet.create({
  short: { minHeight: 49, textAlignVertical: "center" },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
});
