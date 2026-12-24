import type { CoachContract } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { userMessage } from "../../api/client";
import { useMember } from "../../auth/AuthGate";
import { ContractReader } from "../../contracts/ContractReader";
import { firstName } from "../../contracts/labels";
import { Page } from "../../ui/controls";
import { QueryContent } from "../../ui/QueryContent";
import { Header, Sheet } from "../../ui/Surfaces";
import { useClientRead } from "../clientQueries";
import { ConfirmSheet } from "../ConfirmSheet";
import type { ContractScreenState } from "./CoachContracts";
import { DraftBody, DraftPreview } from "./Draft";
import type { ContractFormPart } from "./drafts";
import { RulesList } from "./Rules";
import { SentBody } from "./SentBody";

type Props = {
  id: string; screen: ContractScreenState; show: (screen: ContractScreenState) => void;
  openForm: (contract: CoachContract, part: ContractFormPart, index?: number) => void;
  create: { run: (orderId: string) => void; busy: boolean; error: unknown };
};

export function ContractScreen({ id, screen, show, openForm, create }: Props) {
  const { profile, session: { coachContracts } } = useMember();
  const cache = useQueryClient();
  const query = useClientRead(["contracts", id], () => coachContracts.read(id), screen.item);
  const [cancelling, setCancelling] = useState(false);
  const active = useRef(false);
  const contract = query.isError ? undefined : query.data;
  const draft = contract?.status === "draft";
  const name = firstName(contract?.client.name ?? "");
  const cancel = useMutation({
    networkMode: "always",
    mutationFn: () => coachContracts.cancel(id),
    onSuccess: () => show({ message: draft ? "Đã hủy bản nháp của " + name + "." : "Đã hủy hợp đồng với " + name + "." }),
    // Khách vừa ký xong hoặc bản này đã đóng ở nơi khác: tải lại để thấy đúng tình trạng.
    onError: () => { void query.refetch(); },
    onSettled: () => { active.current = false; },
  });
  const home = (part: Partial<ContractScreenState> = {}) => show({ id, item: contract, ...part });

  if (contract && screen.view === "rules" && draft) {
    return <RulesList contract={contract} back={() => home()} edit={index => openForm(contract, "section", index)} />;
  }
  if (contract && screen.view === "text") {
    return draft ? (
      <DraftPreview contract={contract} back={() => home()} reload={() => show({ id })}
        sent={item => {
          cache.setQueryData(["coach-clients", profile.id, "contracts", id], item);
          show({ id, item, message: "Đã gửi hợp đồng cho " + name + ". Khách nhận email và thấy ngay trong app." });
        }} />
    ) : (
      <ContractReader title="Hợp đồng" backLabel="Quay lại" onBack={() => home()} contract={contract} clientEmpty="Khách chưa ký" />
    );
  }
  const text = () => home({ view: "text" });
  return (
    <Page tab edge refreshing={query.isRefetching && !screen.item} onRefresh={() => { void query.refetch(); }}>
      <Header title={draft ? "Soạn hợp đồng" : "Hợp đồng"} backLabel="Danh sách hợp đồng" onBack={() => show({})} />
      <Sheet one flat style={{ gap: 24 }}>
        <QueryContent query={query} loading="Đang tải hợp đồng…">
          {item => item.status === "draft" ? (
            <DraftBody contract={item} message={screen.message} preview={text} cancel={() => setCancelling(true)}
              open={part => part === "sections" ? home({ view: "rules" }) : openForm(item, part)} />
          ) : (
            <SentBody contract={item} message={screen.message} read={text} cancel={() => setCancelling(true)}
              again={() => create.run(item.orderId)} creating={create.busy} error={create.error} />
          )}
        </QueryContent>
      </Sheet>
      {cancelling && contract && (
        <ConfirmSheet danger title={draft ? "Hủy bản nháp của " + name + "?" : "Hủy hợp đồng với " + name + "?"} confirm="Hủy" cancel="Giữ lại"
          text={draft ? "Phần đã soạn sẽ không mở lại được. Gói tập vẫn giữ nguyên và bạn soạn hợp đồng mới được."
            : "Khách sẽ không ký được bản này nữa. Gói tập vẫn giữ nguyên và bạn soạn lại hợp đồng mới được."}
          busy={cancel.isPending} error={cancel.error ? userMessage(cancel.error) : undefined}
          close={() => {
            cancel.reset();
            setCancelling(false);
          }}
          onConfirm={() => {
            if (active.current) return;
            active.current = true;
            cancel.mutate();
          }} />
      )}
    </Page>
  );
}
