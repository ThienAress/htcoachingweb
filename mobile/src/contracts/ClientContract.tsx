import type { MyContract } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import FilePenLine from "lucide-react-native/icons/file-pen-line";
import { useState } from "react";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { Action, Notice, Page } from "../ui/controls";
import { Header, Sheet } from "../ui/Surfaces";
import { ContractReader } from "./ContractReader";
import { ContractSummary } from "./ContractSummary";
import { waiting } from "./labels";
import { SignContract } from "./SignContract";

/** Khách đọc hết, ký rồi tải bản PDF. Mỗi bước do máy chủ giữ nên thoát ra mở lại vẫn đúng chỗ. */
export function ClientContract({ id }: { id: string }) {
  const c = useTheme();
  const cache = useQueryClient();
  const { profile, session: { contracts } } = useMember();
  const queryKey = ["contract", profile.id, id];
  const query = useQuery({ ...sessionRead, queryKey, queryFn: () => contracts.read(id), retry: false, refetchOnMount: "always" });
  const contract = readable(query);
  const [view, setView] = useState<"sign" | "text">();

  function keep(item: MyContract) {
    cache.setQueryData(queryKey, item);
    void cache.invalidateQueries({ queryKey: ["contracts", profile.id] });
  }
  const finish = useMutation({ networkMode: "always", mutationFn: () => contracts.view(id), onSuccess: keep });

  if (contract && waiting(contract.status) && view === "sign") return (
    <SignContract contract={contract} back={() => setView(undefined)} check={() => query.refetch()} signed={item => {
      setView(undefined);
      keep(item);
    }} />
  );
  if (contract && waiting(contract.status)) {
    const ready = contract.status === "viewed";
    const sign = () => setView("sign");
    return (
      <ContractReader title="Hợp đồng" contract={contract} clientEmpty="Bạn chưa ký" tracked onEnd={() => { if (!ready) finish.mutate(); }}
        footer={done => (
          <>
            {done && finish.error && <Notice>{userMessage(finish.error)}</Notice>}
            {ready || done ? (
              <Action big tone="primary" label="Ký hợp đồng" busy={finish.isPending}
                icon={<FilePenLine size={20} color={finish.isPending ? c.secondary : c.onPrimary} />}
                onPress={() => { if (ready) sign(); else finish.mutate(undefined, { onSuccess: sign }); }} />
            ) : <Action big label="Đọc hết để ký" disabled onPress={() => undefined} />}
          </>
        )} />
    );
  }
  if (contract && view === "text") {
    return <ContractReader title="Hợp đồng" backLabel="Quay lại" onBack={() => setView(undefined)} contract={contract} clientEmpty="Chưa ký" />;
  }
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Hợp đồng" />
      <Sheet one flat style={{ gap: 22 }}>
        <ReadStatus query={query} loading="Đang tải hợp đồng…" />
        {contract && <ContractSummary contract={contract} read={() => setView("text")} checking={query.isFetching} refresh={() => {
          void query.refetch();
          void cache.invalidateQueries({ queryKey: ["contracts", profile.id] });
        }} />}
      </Sheet>
    </Page>
  );
}
