import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { SaveFailure } from "../journal/ReportFields";
import { Action, Notice, Page } from "../ui/controls";
import { StepProgress } from "../ui/StepProgress";
import { Header, Sheet } from "../ui/Surfaces";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import type { Problems } from "./stageForm";

type Props<S extends number> = {
  title: string; label: string; steps: readonly string[]; step: S; go: (step: S) => void;
  dirty: boolean; check: (step: S) => Problems; send: () => Promise<void>; saveLabel: string; close: () => void;
  /** Tên màn mà nút quay lại ở bước đầu dẫn về. */
  firstBackLabel?: string;
  /** Từ bước 2, nút thứ hai lùi về bước trước thay vì thoát hẳn. */
  stepBack?: boolean;
  children: (state: { problems: Problems; disabled: boolean; touch: () => void }) => ReactNode;
};

/** Khung của phiếu nhiều bước chỉ lưu một lần ở bước cuối. Phần đang nhập do nơi gọi giữ, nên khóa máy hay mất mạng không mất. */
export function StepForm<S extends number>({
  title, label, steps, step, go, dirty, check, send, saveLabel, close, firstBackLabel = "Đánh giá cuối giai đoạn", stepBack, children,
}: Props<S>) {
  const offline = useOffline();
  const [checked, setChecked] = useState(false);
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const save = useMutation({ networkMode: "always", mutationFn: send, onSettled: () => { active.current = false; } });
  useMealAccessError(save.error);
  const busy = save.isPending;
  const last = step === steps.length;
  const problems = checked ? check(step) : {};
  const messages = Object.values(problems);

  function move(next: number, keep = false) {
    setChecked(keep);
    save.reset();
    go(next as S);
  }
  function leave() {
    if (dirty) setAsking(true);
    else close();
  }
  function submit() {
    if (active.current || offline) return;
    const wrong = steps.findIndex((_, index) => Object.keys(check(index + 1 as S)).length > 0) + 1;
    if (wrong) return move(wrong, true);
    active.current = true;
    save.mutate();
  }
  function next() {
    if (Object.keys(check(step)).length) setChecked(true);
    else move(step + 1);
  }
  return (
    <Page tab edge key={step}>
      <Header title={title} backLabel={step > 1 ? "Quay lại bước trước" : firstBackLabel} onBack={() => {
        if (busy) return;
        if (step > 1) move(step - 1);
        else leave();
      }} />
      <StepProgress label={label} steps={steps} step={step} />
      <Sheet one flat style={{ gap: 28 }}>
        {children({ problems, disabled: busy, touch: save.reset })}
        <View style={{ gap: 12 }}>
          {save.error && <SaveFailure error={save.error} retry={submit} reload={close} />}
          {offline && <Notice>Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {messages.length > 0 && <TimeWarning>{messages.length === 1 ? messages[0]! : "Còn " + messages.length + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          <Action big tone="primary" label={last ? saveLabel : "Tiếp tục"} busy={busy} disabled={offline && last} onPress={last ? submit : next} />
          {stepBack && step > 1 ? <Action big label="Quay lại" disabled={busy} onPress={() => move(step - 1)} />
            : <Action big label="Thoát" disabled={busy} onPress={leave} />}
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ phần chưa lưu?" text="Những gì đã lưu trước đó vẫn giữ nguyên." confirm="Bỏ" cancel="Ở lại" danger
          close={() => setAsking(false)} onConfirm={close} />
      )}
    </Page>
  );
}
