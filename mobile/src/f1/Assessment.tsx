import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { SaveFailure } from "../journal/ReportFields";
import { Action, Notice, Page } from "../ui/controls";
import { StepProgress } from "../ui/StepProgress";
import { Header, Sheet } from "../ui/Surfaces";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { invalidMetric, missingParts, toAssessment, type AssessmentStep, type AssessmentWork } from "./assessmentForm";
import { assessmentSteps, ratings } from "./assessmentLabels";
import { CardioStep, EnduranceStep, PostureStep, SquatStep, StrengthStep, SummaryStep } from "./AssessmentSteps";
import { useF1Work } from "./work";

const views = [PostureStep, SquatStep, StrengthStep, EnduranceStep, CardioStep, SummaryStep];

/** Các bước đi tự do vì HLV hay làm bài test theo thứ tự khác. Chỉ lưu lên máy chủ một lần ở bước cuối, giống web. */
export function Assessment({ work, close }: { work: AssessmentWork; close: (message?: string) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const offline = useOffline();
  const [checked, setChecked] = useState(false);
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const { id, name, step, values, initial, sheet } = work;
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const save = useMutation({
    networkMode: "always",
    mutationFn: () => f1Customers.saveAssessment(id, toAssessment(work)),
    onSuccess: ({ saved }) => close("Đã lưu đánh giá thể chất của " + name + "." +
      (saved ? " Mức chung: " + ratings[saved.level].label.toLowerCase() + "." : "")),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const busy = save.isPending;
  const last = step === 6;
  const invalid = invalidMetric(work, step);

  function go(next: AssessmentStep) {
    setChecked(false);
    save.reset();
    setWork({ assessment: { ...work, step: next } });
  }
  function leave() {
    if (dirty) setAsking(true);
    else close();
  }
  function back() {
    if (busy) return;
    if (step > 1) go(step - 1 as AssessmentStep);
    else leave();
  }
  function submit() {
    if (active.current || offline) return;
    setChecked(true);
    if (missingParts(work).length || !values.notes.trim()) return;
    active.current = true;
    save.mutate();
  }
  const StepView = views[step - 1]!;
  return (
    <Page tab edge key={step}>
      <Header title={"Đánh giá " + name} backLabel={step > 1 ? "Quay lại bước trước" : "Hồ sơ khách F1"}
        onBack={back} />
      <StepProgress label="Các bước đánh giá" steps={assessmentSteps} step={step} />
      <Sheet one flat style={{ gap: 28 }}>
        <StepView work={work} disabled={busy} checked={checked} go={go} change={part => {
          save.reset();
          setWork({ assessment: { ...work, values: { ...values, ...part } } });
        }} />
        <View style={{ gap: 12 }}>
          {save.error && <SaveFailure error={save.error} retry={submit} reload={() => close()} />}
          {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {invalid && <TimeWarning>Có số chưa đúng, đang báo đỏ ở trên.</TimeWarning>}
          {last && checked && (missingParts(work).length > 0 || !values.notes.trim()) && <TimeWarning>Hãy điền đủ các mục còn thiếu ở trên rồi lưu lại.</TimeWarning>}
          {last ? <Action big tone="primary" label={sheet.saved ? "Cập nhật đánh giá" : "Lưu đánh giá"} busy={busy} disabled={offline} onPress={submit} />
            : <Action big tone="primary" label="Tiếp tục" disabled={invalid} onPress={() => go(step + 1 as AssessmentStep)} />}
          <Action big label="Thoát" disabled={busy} onPress={leave} />
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ phần chưa lưu?" confirm="Bỏ" cancel="Ở lại" danger close={() => setAsking(false)} onConfirm={() => close()}
          text={sheet.saved ? "Đánh giá đã lưu trước đó vẫn giữ nguyên." : "Kết quả đang nhập chưa được lưu lên máy chủ."} />
      )}
    </Page>
  );
}
