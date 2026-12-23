import type { CoachClient } from "@htcoaching/contracts";
import Search from "lucide-react-native/icons/search";
import UserRound from "lucide-react-native/icons/user-round";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Input } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { BottomSheet, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { searchKey } from "./searchKey";
import { SheetTitle } from "./SheetTitle";

const shown = 30;

export function LessonClient({ client, disabled, open }: { client?: SelectedClient; disabled: boolean; open: () => void }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={client ? "Đổi khách, đang chọn " + client.name : "Chọn khách"}
      disabled={disabled} accessibilityState={{ disabled }} onPress={open}
      style={({ pressed }) => [styles.client, { backgroundColor: c.surface, borderColor: c.strongBorder }, pressed && { opacity: 0.7 }]}>
      {client ? <Avatar name={client.name} /> : (
        <View style={[styles.empty, { backgroundColor: c.muted }]}><UserRound size={22} color={c.secondary} /></View>
      )}
      <Text style={[type.label, { flex: 1, color: client ? c.text : c.secondary }]}>{client?.name ?? "Chưa chọn khách"}</Text>
      <Text style={[type.label, { color: c.primary }]}>{client ? "Đổi" : "Chọn"}</Text>
    </Pressable>
  );
}

export function ClientPicker({ title, pick, close }: { title: string; pick: (client: SelectedClient) => void; close: () => void }) {
  const { session } = useMember();
  const c = useTheme();
  const query = useClientRead(["list"], session.coachClients.list);
  const [search, setSearch] = useState("");
  const key = searchKey(search);
  return (
    <BottomSheet label="Chọn khách" close={close} backdropColor={c.shade}>
      <SheetTitle title={title} closeLabel="Đóng danh sách khách" onClose={close} />
      <QueryContent query={query} loading="Đang tải danh sách khách…">
        {(clients: CoachClient[]) => {
          const found = clients.filter(item => searchKey(item.name).includes(key));
          return (
            <>
              {clients.length > 6 && (
                <Input label="Tìm khách theo tên" hideLabel placeholder="Tìm khách theo tên" value={search} maxLength={100}
                  onChangeText={setSearch} returnKeyType="search" autoCorrect={false}
                  leading={<Search size={20} color={c.secondary} />} />
              )}
              {found.length ? (
                <Sheet>
                  {found.slice(0, shown).map((item, index) => (
                    <ListRow key={item.id} flat divider={index > 0} title={item.name} label={"Chọn " + item.name}
                      hint={"Còn " + item.sessions + " buổi"} leading={<Avatar name={item.name} />} onPress={() => pick(item)} />
                  ))}
                </Sheet>
              ) : (
                <Text style={type.body}>{clients.length ? "Không tìm thấy khách phù hợp." : "Chưa có khách đang phụ trách."}</Text>
              )}
              {found.length > shown && <Text style={type.small}>Gõ tên để tìm trong {found.length} khách.</Text>}
            </>
          );
        }}
      </QueryContent>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  client: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
  empty: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
