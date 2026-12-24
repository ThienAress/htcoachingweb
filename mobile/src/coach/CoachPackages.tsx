import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Notice, Page } from "../ui/controls";
import { QueryContent } from "../ui/QueryContent";
import { SearchBox } from "../ui/SearchBox";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { KeptForm, useKeptForm } from "./formWork";
import { PackageDetail } from "./PackageDetail";
import { PackageForm } from "./PackageForm";
import { packageHint } from "./packageLabels";
import { searchKey } from "./searchKey";

/** Danh sách gói tập, hoặc một gói khi có `id`. */
export type PackageScreen = { id?: string; message?: string };
const groups = [
  ["Đang chờ xác nhận", ["pending"]], ["Đang tập", ["active"]], ["Đã kết thúc", ["finished", "cancelled"]],
] as const;
const endedLimit = 100;

function List({ message, search, setSearch, close, open, add }: {
  message?: string; search: string; setSearch: (text: string) => void; close: () => void; open: (id: string) => void; add: () => void;
}) {
  const c = useTheme();
  const { session: { coachPackages } } = useMember();
  const query = useClientRead(["packages"], coachPackages.list);
  const key = searchKey(search);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Gói tập của khách" backLabel="Danh sách khách" onBack={close} actions={(
        <IconButton label="Thêm khách" onPress={add} style={{ backgroundColor: "transparent" }}><Plus size={24} color={c.text} /></IconButton>
      )} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        <SearchBox label="Tìm khách theo tên" value={search} onChange={setSearch} />
        <QueryContent query={query} loading="Đang tải gói tập…">
          {items => {
            const found = items.filter(({ name }) => searchKey(name).includes(key));
            return (
              <>
                {!found.length && (
                  <Text style={[type.small, styles.edge]} accessibilityLiveRegion="polite">
                    {items.length ? "Không tìm thấy khách phù hợp." : "Chưa có gói tập nào. Bấm dấu cộng ở trên để thêm khách đầu tiên."}
                  </Text>
                )}
                {groups.map(([title, states]) => {
                  const rows = found.filter(({ state }) => (states as readonly string[]).includes(state));
                  const ended = title === "Đã kết thúc";
                  return !!rows.length && (
                    <View key={title} style={{ gap: 8 }}>
                      <Text accessibilityRole="header" style={[type.heading, styles.edge]}>{title}</Text>
                      <Sheet>
                        {rows.map((item, index) => (
                          <ListRow key={item.id} divider={index > 0} title={item.name || "Khách chưa có tên"} hint={packageHint(item)}
                            leading={<Avatar name={item.name || "Khách"} soft={ended} />} onPress={() => open(item.id)} />
                        ))}
                      </Sheet>
                      {ended && items.filter(({ state }) => (states as readonly string[]).includes(state)).length >= endedLimit && (
                        <Text style={[type.small, styles.edge]}>Đang hiện {endedLimit} gói kết thúc gần nhất.</Text>
                      )}
                    </View>
                  );
                })}
              </>
            );
          }}
        </QueryContent>
      </View>
    </Page>
  );
}

/** `show` không có tham số là đóng khu gói tập. Biểu mẫu đang nhập được giữ khi mất mạng hoặc khóa máy. */
export function CoachPackages({ screen, show, openClient }: {
  screen?: PackageScreen; show: (screen?: PackageScreen) => void; openClient: (client: SelectedClient) => void;
}) {
  const form = useKeptForm("package");
  const offline = useOffline();
  const [search, setSearch] = useState("");
  if (form.opened) return (
    <KeptForm name="package">
      <PackageForm item={form.opened.item} again={form.opened.again} close={saved => {
        const edited = form.opened!.item && !form.opened!.again;
        form.close();
        // Gửi gói mới xong thì về danh sách, sửa xong thì về đúng gói đó.
        if (saved) show({ id: edited ? saved.id : undefined, message: saved.message });
      }} />
    </KeptForm>
  );
  const close = () => show(screen?.id ? {} : undefined);
  if (offline) return (
    <Page tab edge>
      <Header title="Gói tập của khách" backLabel={screen?.id ? "Gói tập của khách" : "Danh sách khách"} onBack={close} />
      <View style={styles.body}><Notice>Đang mất mạng. Hãy kết nối lại để xem gói tập của khách.</Notice></View>
    </Page>
  );
  if (screen?.id) return (
    <PackageDetail id={screen.id} message={screen.message} back={close} openClient={openClient}
      open={(item, again) => form.open({ item, again, screen: { id: item.id } })} />
  );
  return (
    <List message={screen?.message} search={search} setSearch={setSearch} close={close} open={id => show({ id })}
      add={() => form.open({ screen: {} })} />
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
  edge: { paddingHorizontal: 4 },
});
