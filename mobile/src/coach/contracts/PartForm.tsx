import type { CoachContract, CoachContractEditRequest } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ApiError, keptMessage } from "../../api/client";
import { useMember } from "../../auth/AuthGate";
import { Action, Notice, Page } from "../../ui/controls";
import { Header, Sheet } from "../../ui/Surfaces";
import { useOffline } from "../../ui/useOffline";
import { TimeWarning } from "../../workouts/TimeWarning";
import { ConfirmSheet } from "../ConfirmSheet";
import { useMealAccessError } from "../mealAccess";

export type PartProps = {
  contract: CoachContract;
  /** Có `saved` là đã lưu, không có là bỏ phần đang nhập. */
  close: (saved?: CoachContract) => void;
  /** Bỏ phần đang nhập rồi tải lại bản mới nhất. */
  reopen: () => void;
};
type Parts = Omit<CoachContractEditRequest, "expectedRevision">;

/** Hợp đồng đã đổi ở nơi khác, hoặc đã gửi hay hủy từ web. */
export const changedElsewhere = (error: unknown) => error instanceof ApiError && error.status === 409;

export function usePartSave({ contract, close }: Pick<PartProps, "contract" | "close">) {
  const { session: { coachContracts } } = useMember();
  const offline = useOffline();
  const active = useRef(false);
  const save = useMutation({
    networkMode: "always",
    mutationFn: (parts: Parts) => coachContracts.edit(contract.id, { ...parts, expectedRevision: contract.revision }),
    onSuccess: close,
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  function submit(parts: Parts) {
    if (active.current || offline) return;
    active.current = true;
    save.mutate(parts);
  }
  return { submit, offline, busy: save.isPending, error: save.error, reset: save.reset };
}

type FrameProps = {
  title: string; backLabel?: string; form: ReturnType<typeof usePartSave>; changed: boolean; problems?: number; gap?: number; still?: boolean;
  label?: string; disabled?: boolean; onSave: () => void; close: () => void; reopen: () => void; children: ReactNode;
  /** Nút phụ dưới nút lưu. */
  extra?: ReactNode;
};

/** Khung chung của bốn bảng nhập trong hợp đồng: báo lỗi, giữ phần đang nhập và hỏi lại trước khi bỏ. */
export function PartFrame({
  title, backLabel = "Quay lại hợp đồng", form, changed, problems = 0, gap = 20, still, label = "Lưu", disabled, onSave, close, reopen, children, extra,
}: FrameProps) {
  const [asking, setAsking] = useState(false);
  const { busy, error, offline } = form;
  const conflict = changedElsewhere(error);
  return (
    <Page tab edge still={still}>
      <Header title={title} backLabel={backLabel} onBack={() => { if (!busy) { if (changed) setAsking(true); else close(); } }} />
      <Sheet one flat style={{ gap }}>
        {conflict && (
          <View style={{ gap: 12 }}>
            <TimeWarning>
              Hợp đồng vừa được sửa ở nơi khác. Phần bạn đang nhập vẫn còn. Hãy chép lại chỗ cần giữ rồi mở bản mới.
            </TimeWarning>
            <Action big label="Mở bản mới" onPress={reopen} />
          </View>
        )}
        {children}
        <View style={{ gap: 12 }}>
          {!!error && !conflict && <Notice>{keptMessage(error, "lưu")}</Notice>}
          {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {problems > 0 && <TimeWarning>{"Còn " + problems + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          <Action big tone="primary" label={label} busy={busy} disabled={offline || conflict || disabled} onPress={onSave} />
          {extra}
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ thông tin đang nhập?" text="Hợp đồng giữ nguyên như trước khi sửa." confirm="Bỏ" cancel="Nhập tiếp" danger
          close={() => setAsking(false)} onConfirm={close} />
      )}
    </Page>
  );
}
