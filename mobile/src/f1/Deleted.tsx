import type { DeletedF1Customer } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Page } from "../ui/controls";
import { layout, QueryContent } from "../ui/QueryContent";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useF1Read } from "./queries";

const dayMs = 86_400_000;
export function purgeText(purgeAt: string, now: number) {
  const left = Math.ceil((Date.parse(purgeAt) - now) / dayMs);
  return left > 0 ? "Còn " + left + " ngày để khôi phục" : "Sắp bị xóa vĩnh viễn";
}

export function Deleted({ close, restored }: { close: () => void; restored: (customer: DeletedF1Customer) => void }) {
  const { session: { f1Customers } } = useMember();
  const c = useTheme();
  const query = useF1Read(["deleted"], f1Customers.deleted);
  const [now] = useState(Date.now);
  const [asked, setAsked] = useState<DeletedF1Customer>();
  const active = useRef(false);
  const restore = useMutation({
    networkMode: "always",
    mutationFn: async (customer: DeletedF1Customer) => {
      try {
        await f1Customers.restore(customer.id);
      } catch (error) {
        // Lần khôi phục trước đã xong mà app chưa nhận được phản hồi.
        if (!(error instanceof ApiError && error.code === "F1_CUSTOMER_NOT_DELETED")) throw error;
      }
    },
    onSuccess: (_, customer) => restored(customer),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(restore.error);
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Khách đã xóa" backLabel="Danh sách khách F1" onBack={close} />
      <View style={[layout.stack, { paddingHorizontal: 16 }]}>
        <Text style={type.small}>Khách đã xóa được giữ 7 ngày, sau đó bị xóa vĩnh viễn cùng toàn bộ dữ liệu.</Text>
        <QueryContent query={query} loading="Đang tải khách đã xóa…">
          {items => items.length ? (
            <Sheet>
              {items.map((item, index) => (
                <ListRow key={item.id} divider={index > 0} title={item.name} hint={item.code + ", " + purgeText(item.purgeAt, now).toLowerCase()}
                  label={"Khôi phục " + item.name} leading={<Avatar soft name={item.name} />}
                  trailing={<Text style={[type.label, { color: c.primary }]}>Khôi phục</Text>}
                  onPress={() => { restore.reset(); setAsked(item); }} />
              ))}
            </Sheet>
          ) : <Text style={type.body}>Không có khách nào vừa bị xóa.</Text>}
        </QueryContent>
      </View>
      {asked && (
        <ConfirmSheet title={"Khôi phục " + asked.name + "?"} confirm="Khôi phục" cancel="Để sau" busy={restore.isPending}
          text="Khách sẽ quay lại danh sách cùng toàn bộ dữ liệu và ảnh cũ." error={restore.error ? userMessage(restore.error) : undefined}
          close={() => setAsked(undefined)} onConfirm={() => {
            if (active.current) return;
            active.current = true;
            restore.mutate(asked);
          }} />
      )}
    </Page>
  );
}
