import type { CoachContract, CoachContractItem } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import FilePenLine from "lucide-react-native/icons/file-pen-line";
import Plus from "lucide-react-native/icons/plus";
import { useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { userMessage } from "../../api/client";
import { useMember } from "../../auth/AuthGate";
import { type, useTheme } from "../../theme";
import { Avatar } from "../../ui/Avatar";
import { Action, Notice, Page } from "../../ui/controls";
import { OfflineBlock } from "../../ui/LoadFailure";
import { QueryContent } from "../../ui/QueryContent";
import { Header, IconButton, ListRow, Sheet } from "../../ui/Surfaces";
import { Text } from "../../ui/Text";
import { useOffline } from "../../ui/useOffline";
import { useClientRead } from "../clientQueries";
import { KeptForm, useKeptForm } from "../formWork";
import { packageLabel } from "../packageLabels";
import { ContractScreen } from "./ContractScreen";
import { contractHint } from "./drafts";
import { PartiesForm } from "./PartiesForm";
import { SectionForm } from "./Rules";
import { SignatureForm } from "./SignatureForm";
import { TermsForm } from "./TermsForm";

/** Danh sách hợp đồng, màn chọn gói khi có `choosing`, hoặc một hợp đồng khi có `id`. */
export type ContractScreenState = {
  id?: string; choosing?: boolean; message?: string; view?: "rules" | "text";
  /** Bản vừa nhận từ lần lưu trước, hiện ngay trong lúc tải lại. */
  item?: CoachContract;
};
const groups = [
  ["Bản nháp", ["draft"]], ["Chờ khách ký", ["sent", "viewed", "signing"]], ["Đã ký", ["signed"]], ["Đã đóng", ["expired", "cancelled"]],
] as const;
const step = 20;

function Group({ title, items, open }: { title: string; items: CoachContractItem[]; open: (id: string) => void }) {
  const [shown, setShown] = useState(step);
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={[type.heading, styles.edge]}>{title}</Text>
      <Sheet>
        {items.slice(0, shown).map((item, index) => (
          <ListRow key={item.id} divider={index > 0} title={item.clientName || "Khách chưa có tên"} hint={contractHint(item)}
            leading={<Avatar name={item.clientName || "Khách"} />} onPress={() => open(item.id)} />
        ))}
      </Sheet>
      {items.length > shown && <Action label="Xem thêm" accessibilityLabel={"Xem thêm, " + title} onPress={() => setShown(shown + step)} />}
    </View>
  );
}

function List({ message, close, open, add }: { message?: string; close: () => void; open: (id: string) => void; add: () => void }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { session: { coachContracts } } = useMember();
  const query = useClientRead(["contracts"], coachContracts.list);
  const some = !!query.data?.length && !query.isError;
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Hợp đồng" backLabel="Danh sách khách" onBack={close} style={{ paddingRight: 20 }} actions={some && (width / fontScale < 320 ? (
        <IconButton label="Soạn mới" onPress={add} style={{ backgroundColor: c.primary }}><Plus size={24} color={c.onPrimary} /></IconButton>
      ) : (
        <Action small tone="primary" label="Soạn mới" icon={<Plus size={18} color={c.onPrimary} />} onPress={add} />
      ))} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải hợp đồng…">
          {items => items.length ? groups.map(([title, states]) => {
            const rows = items.filter(({ status }) => (states as readonly string[]).includes(status));
            return !!rows.length && <Group key={title} title={title} items={rows} open={open} />;
          }) : (
            <View style={styles.empty}>
              <View style={[styles.icon, { backgroundColor: c.tint }]}><FilePenLine size={28} color={c.onTint} /></View>
              <Text accessibilityRole="header" style={type.title}>Chưa có hợp đồng nào</Text>
              <Text style={type.body}>Chọn một gói tập đã kích hoạt, điền giá, ký tên rồi gửi. Khách đọc và ký ngay trên app.</Text>
              <Action big tone="primary" label="Soạn hợp đồng" icon={<Plus size={20} color={c.onPrimary} />} style={{ marginTop: 8 }} onPress={add} />
            </View>
          )}
        </QueryContent>
      </View>
    </Page>
  );
}

type Create = { run: (orderId: string) => void; busy: boolean; error: unknown; orderId?: string };

function ChoosePackage({ back, create }: { back: () => void; create: Create }) {
  const { session: { coachContracts } } = useMember();
  const query = useClientRead(["contract-packages"], coachContracts.orders);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Soạn hợp đồng cho ai?" backLabel="Danh sách hợp đồng" onBack={() => { if (!create.busy) back(); }} />
      <View style={[styles.body, { gap: 16 }]}>
        {!!create.error && <Notice>{userMessage(create.error)}</Notice>}
        <QueryContent query={query} loading="Đang tải gói tập…">
          {items => (
            <>
              <Text style={[type.body, styles.edge]}>
                {items.length ? "Gói đã kích hoạt và chưa có hợp đồng." : "Mọi gói đã kích hoạt đều có hợp đồng rồi. Gói mới được kích hoạt sẽ hiện ở đây."}
              </Text>
              {!!items.length && (
                <Sheet>
                  {items.map(({ id, name, package: title, sessions, hasAccount }, index) => (
                    <ListRow key={id} divider={index > 0} title={name || "Khách chưa có tên"} leading={<Avatar name={name || "Khách"} />}
                      hint={packageLabel(title) + (sessions ? ", " + sessions + " buổi" : "")} disabled={create.busy} busy={create.busy && create.orderId === id}
                      onPress={hasAccount ? () => create.run(id) : undefined}>
                      {!hasAccount && <Text style={type.small}>Gói chưa gắn với tài khoản của khách. Hãy nhờ quản trị viên gắn trước.</Text>}
                    </ListRow>
                  ))}
                </Sheet>
              )}
            </>
          )}
        </QueryContent>
      </View>
    </Page>
  );
}

/** `show` không có tham số là đóng khu hợp đồng. Bảng đang nhập được giữ khi mất mạng hoặc khóa máy. */
export function CoachContracts({ screen, show }: { screen?: ContractScreenState; show: (screen?: ContractScreenState) => void }) {
  const { session: { coachContracts } } = useMember();
  const form = useKeptForm("contract");
  const offline = useOffline();
  const active = useRef(false);
  const making = useMutation({
    networkMode: "always",
    mutationFn: coachContracts.create,
    onSuccess: item => show({ id: item.id, item }),
    onSettled: () => { active.current = false; },
  });
  const create: Create = {
    busy: making.isPending, error: making.error, orderId: making.variables,
    run: orderId => {
      if (active.current) return;
      active.current = true;
      making.mutate(orderId);
    },
  };
  if (form.opened) {
    const { contract, part, index } = form.opened;
    // Sửa xong một mục nội quy thì về lại bảng nội quy.
    const view = part === "section" ? "rules" as const : undefined;
    const props = {
      contract,
      close: (saved?: CoachContract) => {
        form.close();
        show({ id: contract.id, item: saved ?? contract, view });
      },
      reopen: () => {
        form.close();
        show({ id: contract.id, view });
      },
    };
    return (
      <KeptForm name="contract">
        {part === "parties" ? <PartiesForm {...props} /> : part === "terms" ? <TermsForm {...props} />
          : part === "signature" ? <SignatureForm {...props} /> : <SectionForm {...props} index={index} />}
      </KeptForm>
    );
  }
  const list = () => {
    making.reset();
    show({});
  };
  if (offline) return (
    <Page tab edge>
      <Header title="Hợp đồng" backLabel={screen?.id || screen?.choosing ? "Danh sách hợp đồng" : "Danh sách khách"}
        onBack={() => screen?.id || screen?.choosing ? list() : show()} />
      <OfflineBlock title="Chưa tải được hợp đồng" />
    </Page>
  );
  if (screen?.id) return (
    <ContractScreen key={screen.id} id={screen.id} screen={screen} show={show} create={create}
      openForm={(contract, part, index) => form.open({ contract, part, index })} />
  );
  if (screen?.choosing) return <ChoosePackage back={list} create={create} />;
  return <List message={screen?.message} close={() => show()} open={id => show({ id })} add={() => show({ choosing: true })} />;
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
  edge: { paddingHorizontal: 4 },
  empty: { gap: 12, paddingHorizontal: 4, paddingTop: 8 },
  icon: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
