import type { CoachContract, ContractPdf } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { isAvailableAsync } from "expo-sharing";
import Download from "lucide-react-native/icons/download";
import Eye from "lucide-react-native/icons/eye";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../../api/client";
import { useMember } from "../../auth/AuthGate";
import { clock, dayOf, termRows, waiting } from "../../contracts/labels";
import { sharePdf } from "../../contracts/sharePdf";
import { type, useTheme } from "../../theme";
import { Action, Notice } from "../../ui/controls";
import { Text } from "../../ui/Text";
import { TimeWarning } from "../../workouts/TimeWarning";
import { PackageRows } from "../PackageRows";
import { ContractHero, Tick } from "./Hero";

type Step = [title: string, hint: string, done: boolean];

function steps({ status, sentAt, viewedAt, signedAt, expiresAt }: CoachContract): Step[] {
  if (!sentAt) return [];
  const list: Step[] = [["Đã gửi cho khách", clock(sentAt), true]];
  if (viewedAt) list.push(["Khách đã xem hết", clock(viewedAt), true]);
  if (status === "signed") list.push(["Khách đã ký", signedAt ? clock(signedAt) : "", true]);
  else if (status === "signing") list.push(["Khách vừa ký", "Đang hoàn tất hợp đồng", false]);
  else if (status === "expired") list.push([viewedAt ? "Khách chưa ký" : "Khách chưa mở hợp đồng", "Hết hạn ký ngày " + dayOf(expiresAt), false]);
  else if (waiting(status)) {
    if (!viewedAt) list.push(["Khách xem hợp đồng", "Khách chưa mở", false]);
    list.push(["Khách ký", "Trước ngày " + dayOf(expiresAt), false]);
  }
  return list;
}

function Timeline({ items }: { items: Step[] }) {
  const c = useTheme();
  return (
    <View>
      {items.map(([title, hint, done], index) => {
        const last = index === items.length - 1;
        return (
          <View key={title} style={[styles.step, !last && { paddingBottom: 18 }]}>
            {!last && <View style={[styles.line, { backgroundColor: c.border }]} />}
            <Tick done={done} size={24} />
            <View style={{ flex: 1 }}>
              <Text style={[type.label, { fontSize: 15 }]}>{title}</Text>
              {!!hint && <Text style={type.small}>{hint}</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Hợp đồng đã gửi, đã ký hoặc đã đóng. `again` tạo bản nháp mới từ cùng gói tập. */
export function SentBody({ contract, message, read, cancel, again, creating, error }: {
  contract: CoachContract; message?: string; read: () => void; cancel: () => void; again: () => void; creating: boolean; error: unknown;
}) {
  const c = useTheme();
  const { session: { coachContracts } } = useMember();
  const { status } = contract;
  const active = useRef(false);
  const file = useRef<ContractPdf>(undefined);
  const pdf = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      if (!(await isAvailableAsync())) throw new ApiError("Máy này chưa hỗ trợ lưu hoặc gửi tệp.", 400);
      file.current ??= await coachContracts.pdf(contract.id);
      await sharePdf(file.current);
    },
    onSettled: () => { active.current = false; },
  });
  const closed = status === "expired" || status === "cancelled";
  return (
    <>
      <ContractHero contract={contract} />
      {!!message && <Notice success>{message}</Notice>}
      {status === "expired" && <TimeWarning>Hợp đồng đã hết hạn ký. Khách không ký được bản này nữa.</TimeWarning>}
      {status === "cancelled" && <TimeWarning>Bạn đã hủy hợp đồng này. Khách không ký được bản này nữa.</TimeWarning>}
      <Timeline items={steps(contract)} />
      <PackageRows rows={termRows(contract.terms).slice(3)} />
      <View style={{ gap: 12 }}>
        {!!error && <Notice>{userMessage(error)}</Notice>}
        {pdf.error && <Notice>{userMessage(pdf.error, "Chưa mở được bản PDF. Bạn thử lại nhé.")}</Notice>}
        {status === "signed" && (
          <Action big tone="primary" label="Tải bản PDF" busy={pdf.isPending} icon={<Download size={20} color={c.onPrimary} />} onPress={() => {
            if (active.current) return;
            active.current = true;
            pdf.mutate();
          }} />
        )}
        {closed && <Action big tone="primary" label="Soạn lại hợp đồng" busy={creating} onPress={again} />}
        <Action big label="Xem hợp đồng" icon={<Eye size={20} color={c.text} />} onPress={read} />
        {waiting(status) && <Action big tone="danger" label="Hủy hợp đồng" style={{ backgroundColor: "transparent" }} onPress={cancel} />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: "row", gap: 14 },
  line: { position: "absolute", left: 11, top: 24, bottom: 0, width: 2 },
});
