import {
  f1IntakeDraftRequest, f1IntakeRequest, type F1Intake, type F1IntakeDraftRequest, type F1IntakeRequest,
} from "@htcoaching/contracts";
import { invalidNumber, numberText, numberValue, type Numeric } from "../journal/numbers";

export type SurveyStep = 1 | 2 | 3 | 4 | 5 | 6;
const roots = [
  "customerInfo", "healthScreening", "lifestyleNutrition", "bodyMetrics", "trainingProfileGoal", "consent",
] as const satisfies readonly (keyof F1IntakeRequest)[];

const field = (label: string, min: number, max: number, unit: string, integer = false) => ({ label, min, max, unit, integer });
export const surveyNumbers = {
  age: field("Tuổi", 1, 100, "tuổi", true),
  mealsPerDay: field("Số bữa mỗi ngày", 1, 10, "bữa", true),
  sleepHours: field("Ngủ mỗi ngày", 0, 24, "giờ"),
  heightCm: field("Chiều cao", 50, 250, "cm"),
  weightKg: field("Cân nặng", 10, 300, "kg"),
  bodyFatPercent: field("Tỷ lệ mỡ", 0, 80, "%"),
  waistCm: field("Vòng eo", 20, 250, "cm"),
  hipCm: field("Vòng hông", 20, 250, "cm"),
  restingHeartRate: field("Nhịp tim nghỉ", 20, 220, "lần/phút"),
  trainingDaysPerWeek: field("Số ngày tập mỗi tuần", 0, 14, "ngày", true),
  sessionDurationMinutes: field("Mỗi buổi tập", 0, 600, "phút", true),
  targetWeightKg: field("Cân nặng mong muốn", 10, 300, "kg"),
} satisfies Record<string, Numeric & { unit: string }>;
export type SurveyNumber = keyof typeof surveyNumbers;

type Info = F1Intake["customerInfo"];
type Health = F1Intake["healthScreening"];
type Life = F1Intake["lifestyleNutrition"];
type Goal = F1Intake["trainingProfileGoal"];
/** Tên các ô không trùng nhau giữa sáu bước, nên để phẳng cho dễ sửa. Số và danh sách giữ nguyên chữ HLV đang gõ. */
export type SurveyValues = Omit<Info, "age"> & Omit<Health, "painLocation"> & Omit<Life, "mealsPerDay" | "sleepHours">
  & Pick<Goal, "currentlyTraining" | "trainingExperience" | "breakDuration" | "primaryGoal" | "targetTimeframe"> & F1Intake["consent"]
  & Record<SurveyNumber | "painLocation" | "sportsHistory", string>;
export type SurveyProblems = Partial<Record<keyof SurveyValues, string>>;
export type SurveyForm = {
  values: SurveyValues; problems: SurveyProblems; disabled: boolean; change: (part: Partial<SurveyValues>) => void;
};

export function surveyValues({ customerInfo, healthScreening, lifestyleNutrition, bodyMetrics, trainingProfileGoal, consent }: F1Intake): SurveyValues {
  const body = Object.fromEntries(Object.entries(bodyMetrics).map(([key, value]) => [key, numberText(value)]));
  return {
    ...customerInfo, age: numberText(customerInfo.age),
    ...healthScreening, painLocation: healthScreening.painLocation.join(", "),
    painLevel: Math.min(10, Math.max(0, Math.round(healthScreening.painLevel))),
    ...lifestyleNutrition, mealsPerDay: numberText(lifestyleNutrition.mealsPerDay), sleepHours: numberText(lifestyleNutrition.sleepHours),
    ...body as Record<keyof F1Intake["bodyMetrics"], string>,
    ...trainingProfileGoal, sportsHistory: trainingProfileGoal.sportsHistory.join(", "),
    trainingDaysPerWeek: numberText(trainingProfileGoal.trainingDaysPerWeek),
    sessionDurationMinutes: numberText(trainingProfileGoal.sessionDurationMinutes), targetWeightKg: numberText(trainingProfileGoal.targetWeightKg),
    ...consent,
  };
}

/** Nội dung gửi lên máy chủ. Mục đang ẩn trên màn thì bỏ, giống web. */
export function toSurvey(values: SurveyValues): F1IntakeRequest {
  const number = (key: SurveyNumber) => numberValue(values[key], surveyNumbers[key].integer);
  const list = (text: string) => text.split(",").map(item => item.trim()).filter(Boolean);
  const { hasPainNow, currentlyTraining, trainingExperience } = values;
  const past = !!trainingExperience && trainingExperience !== "none";
  return {
    customerInfo: {
      fullName: values.fullName.trim(), age: number("age"), gender: values.gender, occupation: values.occupation.trim(),
      phone: values.phone.trim(), email: values.email.trim(),
    },
    healthScreening: {
      hasPainNow, painLocation: hasPainNow ? list(values.painLocation) : [], painLevel: hasPainNow ? values.painLevel : 0,
      injuries: values.injuries.trim(), currentConditions: values.currentConditions.trim(), surgeries: values.surgeries.trim(),
      medications: values.medications.trim(), doctorRestrictions: values.doctorRestrictions.trim(), warningSigns: values.warningSigns,
    },
    lifestyleNutrition: {
      mealsPerDay: number("mealsPerDay"), usuallyEatOut: values.usuallyEatOut, foodAllergies: values.foodAllergies.trim(),
      drinkEnoughWater: values.drinkEnoughWater, sleepHours: number("sleepHours"), stressLevel: values.stressLevel,
      workActivityLevel: values.workActivityLevel,
    },
    bodyMetrics: {
      heightCm: number("heightCm"), weightKg: number("weightKg"), bodyFatPercent: number("bodyFatPercent"),
      waistCm: number("waistCm"), hipCm: number("hipCm"), restingHeartRate: number("restingHeartRate"),
    },
    trainingProfileGoal: {
      currentlyTraining, trainingExperience, primaryGoal: values.primaryGoal, targetWeightKg: number("targetWeightKg"),
      trainingDaysPerWeek: currentlyTraining ? number("trainingDaysPerWeek") : null,
      sessionDurationMinutes: currentlyTraining ? number("sessionDurationMinutes") : null,
      sportsHistory: past ? list(values.sportsHistory) : [], breakDuration: past && !currentlyTraining ? values.breakDuration.trim() : "",
      targetTimeframe: values.targetTimeframe.trim(),
    },
    consent: {
      allowDataStorage: values.allowDataStorage, allowMediaStorage: values.allowMediaStorage, allowAiAnalysis: values.allowAiAnalysis,
    },
  };
}

export const toDraft = (step: SurveyStep, survey: F1IntakeRequest) => {
  const root = roots[step - 1]!;
  return { step, [root]: survey[root] } as F1IntakeDraftRequest;
};
export const stepChanged = (step: SurveyStep, a: F1IntakeRequest, b: F1IntakeRequest) =>
  JSON.stringify(toDraft(step, a)) !== JSON.stringify(toDraft(step, b));

type Issue = { path: PropertyKey[]; code: string; message: string };
/** Lỗi của một phần: số ngoài khoảng, rồi tới các lỗi mà hợp đồng với máy chủ bắt được. */
export function partProblems(root: string, part: object, values: SurveyValues, issues: readonly Issue[] = []): SurveyProblems {
  const found: SurveyProblems = {};
  for (const [key, value] of Object.entries(part)) {
    if (!(key in surveyNumbers) || value === null) continue;
    const name = key as SurveyNumber;
    const { label, min, max } = surveyNumbers[name];
    if (invalidNumber(values[name], surveyNumbers[name])) found[name] = label + " cần từ " + min + " đến " + max + ".";
  }
  for (const { path, code, message } of issues) {
    const key = path[1] as keyof SurveyValues;
    if (path[0] === root) found[key] ??= code === "custom" ? message : "Nội dung này quá dài, hãy viết ngắn lại.";
  }
  return found;
}

/** Tham số draft chỉ bắt lỗi khiến máy chủ không lưu được, còn bấm tiếp thì đòi đủ mục bắt buộc của bước đó. */
export function surveyProblems(step: SurveyStep, values: SurveyValues, draft = false): SurveyProblems {
  const root = roots[step - 1]!;
  const survey = toSurvey(values);
  const checked = draft ? f1IntakeDraftRequest.safeParse(toDraft(step, survey)) : f1IntakeRequest.safeParse(survey);
  return partProblems(root, survey[root], values, checked.error?.issues);
}

export type SurveyWork = {
  id: string; name: string; submitted: boolean; step: SurveyStep; values: SurveyValues;
  /** Bản máy chủ đang giữ, để biết bước nào còn thay đổi chưa lưu. */
  saved: F1IntakeRequest;
};

/** Mở lại đúng bước còn dở. Khảo sát đã hoàn tất thì xem lại từ đầu. */
export function openSurvey(id: string, name: string, intake: F1Intake): SurveyWork {
  const values = surveyValues(intake);
  const step = intake.started && !intake.submitted ? Math.min(intake.step + 1, 6) : 1;
  return { id, name, submitted: intake.submitted, step: step as SurveyStep, values, saved: toSurvey(values) };
}
export const surveyStepNumbers = [1, 2, 3, 4, 5, 6] as const satisfies readonly SurveyStep[];
