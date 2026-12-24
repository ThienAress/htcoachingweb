import type { MyContractItem } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import FilePenLine from "lucide-react-native/icons/file-pen-line";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/member";
import { packageLabel } from "../coach/packageLabels";
import { type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { dayOf, waiting } from "./labels";

export function useMyContracts() {
  const { profile, session } = useMember();
  return useQuery({ ...sessionRead, queryKey: ["contracts", profile.id], queryFn: session.contracts.list, retry: false, staleTime: 20_000 });
}

export const openContract = (id: string) => router.push({ pathname: "/contracts", params: { id } });

/** Hợp đồng HLV vừa gửi. Không có gì chờ ký hoặc chưa tải được thì không chiếm chỗ trên màn. */
export function WaitingContracts() {
  const c = useTheme();
  const items = readable(useMyContracts())?.filter(({ status }) => waiting(status));
  if (!items?.length) return null;
  return items.map(({ id, coachName, expiresAt }) => {
    const hint = (coachName ? "HLV " + coachName + " gửi, ký trước " : "Ký trước ") + dayOf(expiresAt);
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityLabel={"Hợp đồng chờ bạn ký, " + hint} onPress={() => openContract(id)}
        style={({ pressed }) => [styles.card, { backgroundColor: c.tint }, pressed && { opacity: 0.8 }]}>
        <FilePenLine size={26} color={c.onTint} />
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: c.onTint }]}>Hợp đồng chờ bạn ký</Text>
          <Text style={[type.body, { color: c.text }]}>{hint}</Text>
        </View>
        <ChevronRight size={20} color={c.onTint} />
      </Pressable>
    );
  });
}

function rowHint({ status, expiresAt, signedAt }: MyContractItem) {
  if (waiting(status)) return "Chờ bạn ký, trước " + dayOf(expiresAt);
  if (status === "signed") return signedAt ? "Đã ký ngày " + dayOf(signedAt) : "Đã ký";
  if (status === "signing") return "Đang hoàn tất";
  return status === "expired" ? "Hết hạn ký ngày " + dayOf(expiresAt) : "HLV đã hủy";
}

/** Mọi hợp đồng của khách, nằm trong Gói của tôi. */
export function ContractList() {
  const c = useTheme();
  const query = useMyContracts();
  const items = readable(query);
  if (!query.isError && !items?.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={type.title}>Hợp đồng</Text>
      {query.isError && <ReadStatus part query={query} loading="Đang tải hợp đồng…" />}
      {!!items?.length && (
        <Sheet>
          {items.map((item, index) => {
            const title = packageLabel(item.packageName);
            return (
              <ListRow key={item.id} divider={index > 0} title={title} label={"Hợp đồng " + title + ", " + rowHint(item)} hint={rowHint(item)}
                leading={<FilePenLine size={24} color={c.secondary} />} onPress={() => openContract(item.id)} />
            );
          })}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 20, padding: 16 },
});
