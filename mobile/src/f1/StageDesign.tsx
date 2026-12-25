import { useEffect } from "react";
import { useMember } from "../auth/AuthGate";
import { ContentStep } from "./ContentStep";
import { changeDesign, designProblems, refill, same, sessionsOf, toDesign, type DesignWork } from "./designForm";
import { designSteps } from "./designLabels";
import { useF1Read } from "./queries";
import { NumbersStep, PhaseStep, ScheduleStep } from "./StageDesignSteps";
import { StepForm } from "./StepForm";
import { useF1Work } from "./work";

const views = [PhaseStep, ScheduleStep, ContentStep, NumbersStep];

/** HLV tự thiết kế một giai đoạn. Số dự kiến do máy chủ tính theo giai đoạn, số tuần và số buổi đang chọn, cùng cách tính với web. */
export function StageDesign({ work, close }: { work: DesignWork; close: (message?: string) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const { id, order, step, values, initial } = work;
  // Ba bước đầu chỉ cần phần chữ, không đổi theo số tuần. Bước cuối mới tính lại số theo đúng lựa chọn.
  const { weeks, days } = step === 4 ? values : initial;
  const params = { stage: order, phase: values.phase, weeks, sessions: Math.max(1, sessionsOf({ days })) };
  const suggestion = useF1Read([id, "stage-suggestion", ...Object.values(params).map(String)], () => f1Customers.stageSuggestion(id, params));
  const { data } = suggestion;
  useEffect(() => {
    const next = data ? refill(work, data) : work;
    if (next !== work) setWork({ design: next });
  }, [data, work, setWork]);
  const StepView = views[step - 1]!;
  return (
    <StepForm title={"Thiết kế giai đoạn " + order} label="Các bước thiết kế giai đoạn" steps={designSteps} step={step} stepBack
      firstBackLabel={order === 1 ? "Dự đoán kết quả" : undefined}
      go={next => setWork({ design: { ...work, step: next } })} dirty={!same(values, initial)} check={at => designProblems(work, at)}
      close={() => close()} saveLabel={"Lưu giai đoạn " + order} send={async () => {
        await f1Customers.saveStageDesign(id, toDesign(work));
        close("Đã lưu giai đoạn " + order + ".");
      }}>
      {({ problems, disabled, touch }) => (
        <StepView work={work} problems={problems} disabled={disabled} suggestion={suggestion} change={part => {
          touch();
          setWork({ design: changeDesign(work, part) });
        }} />
      )}
    </StepForm>
  );
}
