import type { F1Customer } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { keptMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "../coach/mealAccess";
import { SheetTitle } from "../coach/SheetTitle";
import { Choices } from "../selfAssessment/Fields";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { BottomSheet } from "../ui/Surfaces";
import { useOffline } from "../ui/useOffline";
import { decisions } from "./labels";
import { useF1Work, type Review } from "./work";

/** HLV chịu trách nhiệm quyết định cho khách đang bị hoãn, nên phải tự chọn, không chọn sẵn. */
export function ReviewSheet({ id, review, saved }: { id: string; review: Review; saved: (customer: F1Customer) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const offline = useOffline();
  const [missing, setMissing] = useState(false);
  const active = useRef(false);
  const { decision, note } = review;
  const save = useMutation({
    networkMode: "always",
    mutationFn: () => f1Customers.review(id, { decision: decision!, note }),
    onSuccess: saved,
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const busy = save.isPending;
  const change = (part: Partial<Review>) => {
    save.reset();
    setMissing(false);
    setWork({ review: { ...review, ...part } });
  };
  const close = () => { if (!busy) setWork({ review: undefined }); };
  return (
    <BottomSheet label="Quyết định cho khách đánh giá" close={close}>
      <SheetTitle title="Quyết định của HLV" closeLabel="Đóng" onClose={close} disabled={busy}
        hint="Dựa trên khảo sát, giấy tờ của bác sĩ hoặc trao đổi trực tiếp với khách." />
      <Choices title="Cho khách đánh giá thể chất thế nào?" options={decisions} value={decision ?? ""} disabled={busy}
        problem={missing ? "Hãy chọn một quyết định." : undefined} onChange={next => change({ decision: next })} />
      <Input label="Ghi chú của HLV" placeholder="Không bắt buộc" value={note} multiline maxLength={1000} editable={!busy}
        onChangeText={text => change({ note: text })} />
      {save.error && <Notice>{keptMessage(save.error, "lưu")}</Notice>}
      {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để lưu.</Notice>}
      <Action big tone="primary" label="Lưu quyết định" busy={busy} disabled={offline} onPress={() => {
        if (active.current) return;
        if (!decision) return setMissing(true);
        active.current = true;
        save.mutate();
      }} />
    </BottomSheet>
  );
}
