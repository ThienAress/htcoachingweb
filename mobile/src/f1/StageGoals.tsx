import { f1StageGoalsRequest, type F1Intake, type F1StageGoals, type F1StageGoalsRequest } from "@htcoaching/contracts";
import { useMember } from "../auth/AuthGate";
import { goalSteps } from "./stageLabels";
import type { Problems } from "./stageForm";
import { StepForm } from "./StepForm";
import { partProblems, surveyValues, toSurvey, type SurveyValues } from "./surveyForm";
import { GoalStep, HealthStep, LifestyleStep } from "./SurveySteps";
import { useF1Work } from "./work";

export type GoalStepNumber = 1 | 2 | 3;
export type GoalsWork = { id: string; step: GoalStepNumber; order: number; revision: string; confirmed: boolean; values: SurveyValues; initial: SurveyValues };

/** Các phần khảo sát không hỏi lại ở đây để trống, chỉ để dùng chung ô nhập với khảo sát. */
const unused: Pick<F1Intake, "started" | "submitted" | "step" | "customerInfo" | "bodyMetrics" | "consent"> = {
  started: true, submitted: true, step: 1, customerInfo: { fullName: "", age: null, gender: null, occupation: "", phone: "", email: "" },
  bodyMetrics: { heightCm: null, weightKg: null, bodyFatPercent: null, waistCm: null, hipCm: null, restingHeartRate: null },
  consent: { allowDataStorage: false, allowMediaStorage: false, allowAiAnalysis: false },
};
export function openGoals(id: string, { order, revision, confirmed, healthScreening, lifestyleNutrition, trainingProfileGoal }: F1StageGoals): GoalsWork {
  const values = surveyValues({
    ...unused, healthScreening, lifestyleNutrition,
    trainingProfileGoal: { ...trainingProfileGoal, sportsHistory: [], trainingExperience: null, breakDuration: "" },
  });
  return { id, step: 1, order, revision, confirmed, values, initial: values };
}

export function toGoals({ revision, values }: GoalsWork): F1StageGoalsRequest {
  const { healthScreening, lifestyleNutrition, trainingProfileGoal: goal } = toSurvey(values);
  return {
    revision, healthScreening, lifestyleNutrition,
    trainingProfileGoal: {
      currentlyTraining: goal.currentlyTraining, trainingDaysPerWeek: goal.trainingDaysPerWeek, sessionDurationMinutes: goal.sessionDurationMinutes,
      primaryGoal: goal.primaryGoal, targetWeightKg: goal.targetWeightKg, targetTimeframe: goal.targetTimeframe,
    },
  };
}

const roots = ["trainingProfileGoal", "healthScreening", "lifestyleNutrition"] as const;
const views = [GoalStep, HealthStep, LifestyleStep];
function goalProblems(work: GoalsWork, step: GoalStepNumber) {
  const request = toGoals(work);
  const root = roots[step - 1]!;
  return partProblems(root, request[root], work.values, f1StageGoalsRequest.safeParse(request).error?.issues);
}

/** Mục tiêu, sức khỏe và lối sống cập nhật cho giai đoạn mới. Khảo sát ban đầu của khách giữ nguyên. */
export function StageGoals({ work, close }: { work: GoalsWork; close: (message?: string) => void }) {
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const { id, step, order, confirmed, values, initial } = work;
  const StepView = views[step - 1]!;
  return (
    <StepForm title={"Mục tiêu giai đoạn " + order} label="Các bước cập nhật mục tiêu" steps={goalSteps} step={step}
      go={next => setWork({ stageGoals: { ...work, step: next } })} dirty={JSON.stringify(values) !== JSON.stringify(initial)}
      check={at => goalProblems(work, at) as Problems} close={() => close()} saveLabel={confirmed ? "Cập nhật mục tiêu" : "Lưu và mở giai đoạn " + order}
      send={async () => {
        await f1Customers.saveStageGoals(id, order - 1, toGoals(work));
        close((confirmed ? "Đã cập nhật mục tiêu giai đoạn " : "Đã mở giai đoạn ") + order + ".");
      }}>
      {({ problems, disabled, touch }) => (
        <StepView form={{
          values, problems, disabled,
          change: part => {
            touch();
            setWork({ stageGoals: { ...work, values: { ...values, ...part } } });
          },
        }} />
      )}
    </StepForm>
  );
}
