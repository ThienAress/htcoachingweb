import { savedPlanRequest, type MealTotals, type SavedPlan, type SavedPlanRequest } from "@htcoaching/contracts";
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
  /** Thực đơn đã lưu đang sửa. Tên giữ nguyên, đổi tên ở màn thực đơn đã lưu. */
  replacing?: SavedPlan; unchanged?: boolean;
  canSave: boolean; offline: boolean; reviewedAt: string; target: MealTotals | null;
  meals: SavedPlanRequest["meals"]; onLock: (locked: boolean) => void;
};

export function SaveDraft({ replacing, unchanged, canSave, offline, reviewedAt, meals, target, onLock }: SaveProps) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [title, setTitle] = useState(replacing?.title ?? "");
  const [confirm, setConfirm] = useState<SavedPlanRequest>();
  const lastAttempt = useRef<SavedPlanRequest | undefined>(undefined);
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: ({ title: name, ...content }: SavedPlanRequest) => replacing
      ? session.nutrition.revise(replacing.id, content) : session.nutrition.save({ ...content, title: name }),
    onSuccess: plan => {
      cache.setQueryData(["saved-plan", profile.id, plan.id], plan);
      void cache.invalidateQueries({ queryKey: ["meal-options", profile.id, "plans"] });
      onLock(false);
      // Rời màn chỉnh sửa trước, để nút quay lại ở thực đơn mới về danh sách chứ không về bản cũ.
      if (replacing && router.canGoBack()) router.back();
      router.replace({ pathname: "/saved-plan", params: { id: plan.id } });
    },
    onSettled: () => { saving.current = false; },
  });
  if (!canSave) return <Notice tone="warning">Tính năng lưu thực đơn đang tạm dừng.</Notice>;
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
      {!replacing && <Input label="Tên thực đơn" maxLength={30} value={title} onChangeText={setTitle} editable={!confirm}
        placeholder="Ví dụ: Ngày nghỉ" containerStyle={{ gap: 8 }} />}
      {confirm ? (
        <ConfirmBox text={replacing ? "Lưu thay đổi vào “" + confirm.title + "”, gồm " + confirm.meals.length + " bữa?"
          : "Lưu “" + confirm.title + "” gồm " + confirm.meals.length + " bữa vào tài khoản của bạn?"}
          error={save.error ? userMessage(save.error) : undefined} cancel="Chỉnh lại" busy={save.isPending} onCancel={() => {
            setConfirm(undefined);
            save.reset();
            onLock(false);
          }}>
          <Action label={save.isError ? "Thử lại" : "Xác nhận lưu"} tone="primary"
            busy={save.isPending} disabled={offline || save.isSuccess} onPress={send} />
        </ConfirmBox>
      ) : (
        <Action big label={replacing ? "Lưu thay đổi" : "Lưu thực đơn"} tone="primary"
          disabled={offline || (replacing && unchanged) || !title.trim() || !meals.length} onPress={prepare} />
      )}
    </>
  );
}
