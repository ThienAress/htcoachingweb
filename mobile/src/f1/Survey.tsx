import type { F1Customer } from "@htcoaching/contracts";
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
import { permissions, surveySteps } from "./labels";
import {
  stepChanged, surveyProblems, surveyStepNumbers, toDraft, toSurvey, type SurveyProblems, type SurveyStep, type SurveyValues, type SurveyWork,
} from "./surveyForm";
import { surveyViews } from "./SurveySteps";
import { useF1Work } from "./work";

const resultText = ({ name, testPermission }: F1Customer) => "Đã hoàn tất khảo sát của " + name + "." +
  (testPermission ? " Kết quả: " + permissions[testPermission].toLowerCase() + "." : "");

/** Khảo sát chưa xong thì mỗi bước lưu nháp khi bấm tiếp. Bản đã hoàn tất chỉ gửi lên khi hoàn tất lại, để không mất kết quả đang có. */
export function Survey({ work, close }: { work: SurveyWork; close: (message?: string) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const offline = useOffline();
  const [problems, setProblems] = useState<SurveyProblems>({});
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const { id, name, submitted, step, values } = work;
  const survey = toSurvey(values);
  const changed = surveyStepNumbers.filter(item => stepChanged(item, survey, work.saved));

  function go(next: SurveyStep, part: Partial<SurveyWork> = {}) {
    setProblems({});
    setWork({ survey: { ...work, ...part, step: next } });
  }
  const write = useMutation({
    networkMode: "always",
    mutationFn: async (action: "next" | "later" | "finish") => {
      if (action === "finish") return close(resultText(await f1Customers.submitIntake(id, survey)));
      if (action === "next" && submitted) return go(step + 1 as SurveyStep);
      // Bản nháp chưa có thì vẫn lưu bước đang mở, để lần sau mở lại đúng chỗ.
      const pending = action === "next" ? [step] : changed.length ? changed : [step];
      for (const item of pending) await f1Customers.saveIntake(id, toDraft(item, survey));
      if (action === "later") close("Đã lưu nháp khảo sát của " + name + ".");
      else go(step + 1 as SurveyStep, { saved: { ...work.saved, ...toSection(step) } });
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(write.error);
  function toSection(item: SurveyStep) {
    const { step: _, ...section } = toDraft(item, survey);
    return section;
  }
  const busy = write.isPending;

  function run(action: "next" | "later" | "finish") {
    if (active.current || (offline && !(submitted && action === "next"))) return;
    write.reset();
    const check = action === "finish" ? surveyStepNumbers : action === "later" ? [...changed, step] : [step];
    for (const item of check) {
      const found = surveyProblems(item, values, action === "later");
      if (!Object.keys(found).length) continue;
      if (item !== step) go(item);
      return setProblems(found);
    }
    setProblems({});
    active.current = true;
    write.mutate(action);
  }
  function back() {
    if (busy) return;
    write.reset();
    if (step > 1) go(step - 1 as SurveyStep);
    else if (changed.length) setAsking(true);
    else close();
  }
  const form = {
    values, problems, disabled: busy,
    change(part: Partial<SurveyValues>) {
      write.reset();
      setProblems(old => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in part))));
      setWork({ survey: { ...work, values: { ...values, ...part } } });
    },
  };
  const StepView = surveyViews[step - 1]!;
  const count = Object.keys(problems).length;
  const last = step === 6;
  return (
    <Page tab edge key={step}>
      <Header title={"Khảo sát " + name} backLabel={step > 1 ? "Quay lại bước trước" : "Hồ sơ khách F1"} onBack={back} />
      <StepProgress label="Các bước khảo sát" steps={surveySteps} step={step} />
      <Sheet one flat style={{ gap: 28 }}>
        <StepView form={form} />
        <View style={{ gap: 12 }}>
          {write.error && <SaveFailure error={write.error} retry={() => run(write.variables!)} reload={() => close()} />}
          {offline && <Notice>Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {count > 0 && <TimeWarning>{count === 1 ? Object.values(problems)[0]! : "Còn " + count + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          {last && submitted && <TimeWarning>Hoàn tất lại sẽ thay kết quả khảo sát cũ. Quyết định trước đây của bạn về đánh giá cũng được tính lại.</TimeWarning>}
          <Action big tone="primary" label={last ? "Hoàn tất khảo sát" : "Tiếp tục"} busy={busy} disabled={offline && (last || !submitted)}
            onPress={() => run(last ? "finish" : "next")} />
          {submitted ? <Action big label="Thoát" disabled={busy} onPress={() => { if (changed.length) setAsking(true); else close(); }} />
            : <Action big label="Lưu nháp và để sau" disabled={busy || offline} onPress={() => run("later")} />}
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ phần chưa lưu?" text={submitted ? "Khảo sát đã hoàn tất trước đó vẫn giữ nguyên." : "Các bước đã lưu nháp vẫn còn."}
          confirm="Bỏ" cancel="Ở lại" danger close={() => setAsking(false)} onConfirm={() => close()} />
      )}
    </Page>
  );
}
