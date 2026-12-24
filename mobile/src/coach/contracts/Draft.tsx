import type { CoachContract } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import Send from "lucide-react-native/icons/send";
import { useRef, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../../api/client";
import { useMember } from "../../auth/AuthGate";
import { ContractReader } from "../../contracts/ContractReader";
import { dayOf, firstName } from "../../contracts/labels";
import { font, type, useTheme } from "../../theme";
import { Action, Notice } from "../../ui/controls";
import { ListRow } from "../../ui/Surfaces";
import { Text } from "../../ui/Text";
import { TimeWarning } from "../../workouts/TimeWarning";
import { ConfirmSheet } from "../ConfirmSheet";
import { draftRows, type DraftRow } from "./drafts";
import { ContractHero, Tick } from "./Hero";
import { changedElsewhere } from "./PartForm";

export function DraftBody({ contract, message, open, preview, cancel }: {
  contract: CoachContract; message?: string; open: (part: DraftRow["part"]) => void; preview: () => void; cancel: () => void;
}) {
  const c = useTheme();
  const ready = !contract.missing.length;
  return (
    <>
      <ContractHero contract={contract} />
      {!!message && <Notice success>{message}</Notice>}
      <View>
        {draftRows(contract).map(({ part, title, hint, done }, index) => (
          <ListRow key={part} flat divider={index > 0} title={title} label={title + ", " + hint} leading={<Tick done={done} />} onPress={() => open(part)}>
            <Text style={done ? type.small : [type.small, { fontFamily: font.semibold, color: c.primary }]}>{hint}</Text>
          </ListRow>
        ))}
      </View>
      <View style={{ gap: 12 }}>
        <Action big tone="primary" label={ready ? "Xem trước và gửi" : "Xem trước"} onPress={preview} />
        <Action big tone="danger" label="Hủy bản nháp" style={{ backgroundColor: "transparent" }} onPress={cancel} />
        <Text style={[type.small, { textAlign: "center" }]}>Khách cần ký trước {dayOf(contract.expiresAt)}.</Text>
      </View>
    </>
  );
}

/** Đúng bản khách sẽ đọc. Đủ bốn phần thì có nút gửi, gửi xong là không sửa được nữa nên hỏi lại một lần. */
export function DraftPreview({ contract, back, sent, reload }: {
  contract: CoachContract; back: () => void; sent: (contract: CoachContract) => void; reload: () => void;
}) {
  const c = useTheme();
  const { session: { coachContracts } } = useMember();
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const send = useMutation({
    networkMode: "always",
    mutationFn: () => coachContracts.send(contract.id, contract.revision),
    onSuccess: sent, onSettled: () => { active.current = false; },
  });
  const conflict = changedElsewhere(send.error);
  const name = firstName(contract.client.name);
  return (
    <>
      <ContractReader title="Xem trước" backLabel="Quay lại hợp đồng" onBack={back} contract={contract} clientEmpty="Ký sau khi đọc hết"
        footer={contract.missing.length || contract.status !== "draft" ? undefined : () => conflict ? (
          <>
            <TimeWarning>Hợp đồng vừa được sửa ở nơi khác. Hãy mở bản mới và xem lại trước khi gửi.</TimeWarning>
            <Action big label="Mở bản mới" onPress={reload} />
          </>
        ) : (
          <Action big tone="primary" label={"Gửi cho " + name} icon={<Send size={20} color={c.onPrimary} />} onPress={() => {
            send.reset();
            setAsking(true);
          }} />
        )} />
      {asking && !conflict && (
        <ConfirmSheet title={"Gửi hợp đồng cho " + name + "?"} text="Sau khi gửi, bạn không sửa được nữa. Muốn đổi thì hủy hợp đồng này rồi soạn lại."
          confirm="Gửi" cancel="Xem lại" busy={send.isPending} error={send.error ? userMessage(send.error) : undefined} close={() => setAsking(false)}
          onConfirm={() => {
            if (active.current) return;
            active.current = true;
            send.mutate();
          }}>
          <Text style={[type.body, { color: c.secondary }]}>Khách nhận email ở {contract.client.email} và thấy hợp đồng ngay trong app.</Text>
        </ConfirmSheet>
      )}
    </>
  );
}
