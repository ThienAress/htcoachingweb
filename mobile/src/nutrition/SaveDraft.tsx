import { savedPlanRequest, type MealTotals, type SavedPlanRequest } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { ConfirmBox } from "./ConfirmBox";

type SaveProps = {
  canSave: boolean; offline: boolean; reviewedAt: string; target: MealTotals | null;
  meals: SavedPlanRequest["meals"]; onLock: (locked: boolean) => void;
};

export function SaveDraft({ canSave, offline, reviewedAt, meals, target, onLock }: SaveProps) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [title, setTitle] = useState("");
  const [confirm, setConfirm] = useState<SavedPlanRequest>();
  const lastAttempt = useRef<SavedPlanRequest | undefined>(undefined);
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: session.nutrition.save,
    onSuccess: plan => {
      cache.setQueryData(["saved-plan", profile.id, plan.id], plan);
      void cache.invalidateQueries({ queryKey: ["meal-options", profile.id, "plans"] });
      onLock(false);
      router.replace({ pathname: "/saved-plan", params: { id: plan.id } });
    },
    onSettled: () => { saving.current = false; },
  });
  if (!canSave) return <Notice>Tính năng lưu thực đơn đang tạm dừng.</Notice>;
  function prepare() {
    const draft = { reviewedAt, meals, target, title: title.trim() };
    const prior = lastAttempt.current;
    const same = prior && JSON.stringify({ ...draft, requestId: prior.requestId }) === JSON.stringify(prior);
    const next = same ? prior : { ...draft, requestId: randomUUID() };
    if (!savedPlanRequest.safeParse(next).success) return;
    lastAttempt.current = next;
    setConfirm(next);
    onLock(true);
  }
  function send() {
    if (saving.current || !confirm || offline) return;
    saving.current = true;
    save.mutate(confirm);
  }
  return (
    <>
      <Input label="Tên thực đơn" maxLength={30} value={title} onChangeText={setTitle} editable={!confirm}
        placeholder="Ví dụ: Ngày nghỉ" containerStyle={{ gap: 8 }} />
      {confirm ? (
        <ConfirmBox text={"Lưu “" + confirm.title + "” gồm " + confirm.meals.length + " bữa vào tài khoản của bạn?"}
          error={save.error ? userMessage(save.error) : undefined} cancel="Chỉnh lại" busy={save.isPending} onCancel={() => {
            setConfirm(undefined);
            save.reset();
            onLock(false);
          }}>
          <Action label={save.isError ? "Thử lại" : "Xác nhận lưu"} tone="primary"
            busy={save.isPending} disabled={offline || save.isSuccess} onPress={send} />
        </ConfirmBox>
      ) : (
        <Action big label="Lưu thực đơn" tone="primary" disabled={offline || !title.trim() || !meals.length} onPress={prepare} />
      )}
    </>
  );
}
