import {
  SELF_ASSESSMENT_LIMITS as limits, type SelfAssessment, type SelfAssessmentDraft, type SelfAssessmentDraftRequest,
} from "@htcoaching/contracts";
import { invalidNumber, numberText, numberValue, type Numeric } from "../journal/numbers";

export type Step = 1 | 2 | 3;
type Draft = SelfAssessmentDraft;

const field = (label: string, [min, max]: readonly [number, number], unit: string, integer = false) =>
  ({ label, min, max, unit, integer });
export const numbers = {
  age: field("Tuổi", limits.age, "tuổi", true),
  heightCm: field("Chiều cao", limits.heightCm, "cm"),
  weightKg: field("Cân nặng", limits.weightKg, "kg"),
  waistCm: field("Vòng eo", limits.waistCm, "cm"),
  hipCm: field("Vòng hông", limits.hipCm, "cm"),
  restingHeartRate: field("Nhịp tim nghỉ", limits.restingHeartRate, "lần/phút", true),
  sleepHours: field("Ngủ mỗi đêm", limits.sleepHours, "giờ"),
  trainingDaysPerWeek: field("Buổi tập mỗi tuần", limits.trainingDaysPerWeek, "buổi", true),
  sessionDurationMinutes: field("Mỗi buổi tập", limits.sessionDurationMinutes, "phút", true),
  pushReps: field("Số lần hít đất", limits.reps, "lần", true),
  chairReps: field("Số lần đứng lên", limits.reps, "lần", true),
  plankSeconds: field("Thời gian giữ plank", limits.seconds, "giây", true),
  walkMinutes: field("Thời gian đi bộ", limits.minutes, "phút"),
  walkEndHeartRate: field("Nhịp tim cuối bài", limits.endHeartRate, "lần/phút", true),
} satisfies Record<string, Numeric & { unit: string }>;
export type NumberKey = keyof typeof numbers;

export type Values = Omit<Draft["screening"], "hasPainNow">
  & Pick<Draft["profile"], "gender" | "stressLevel" | "workActivityLevel">
  & Pick<Draft["training"], "trainingExperience" | "breakDuration" | "primaryGoal" | "equipment">
  & Record<NumberKey, string>
  & {
    consent: boolean; currentlyTraining: "yes" | "no" | "";
    pushVariant: Draft["tests"]["upperBodyPush"]["variant"]; plankVariant: Draft["tests"]["coreEndurance"]["variant"];
  };
export type Work = { step: Step; values: Values };
export type Problems = Partial<Record<keyof Values, string>>;
export type Form = {
  values: Values; problems: Problems; disabled: boolean; change: (part: Partial<Values>) => void;
};

const text = (value: number | null | undefined) => numberText(value ?? null);

export function profileValues(draft: Draft | null) {
  const { profile, training } = draft ?? {};
  return {
    age: text(profile?.age), gender: profile?.gender ?? "", heightCm: text(profile?.heightCm), weightKg: text(profile?.weightKg),
    waistCm: text(profile?.waistCm), hipCm: text(profile?.hipCm), restingHeartRate: text(profile?.restingHeartRate),
    sleepHours: text(profile?.sleepHours), stressLevel: profile?.stressLevel ?? "", workActivityLevel: profile?.workActivityLevel ?? "",
    // Chưa chọn kinh nghiệm nghĩa là chưa làm bước này, nên chưa thể nói là "hiện chưa tập".
    currentlyTraining: !training?.trainingExperience ? "" : training.currentlyTraining ? "yes" : "no",
    trainingExperience: training?.trainingExperience ?? "", trainingDaysPerWeek: text(training?.trainingDaysPerWeek),
    sessionDurationMinutes: text(training?.sessionDurationMinutes), breakDuration: training?.breakDuration ?? "",
    primaryGoal: training?.primaryGoal ?? "", equipment: training?.equipment ?? "",
  } satisfies Partial<Values>;
}

/** Mở lại đúng bước còn dở. Lần làm mới thì phần hồ sơ được máy chủ điền sẵn sau khi lưu bước 1. */
export function startWork({ draft, consented }: SelfAssessment): Work {
  const { screening, tests } = draft ?? {};
  return {
    step: draft ? Math.min(draft.step + 1, 3) as Step : 1,
    values: {
      ...profileValues(draft), consent: consented,
      painLevel: screening?.painLevel ?? 0, painLocation: screening?.painLocation ?? [], warningSigns: screening?.warningSigns ?? [],
      injuries: screening?.injuries ?? "", currentConditions: screening?.currentConditions ?? "", surgeries: screening?.surgeries ?? "",
      medications: screening?.medications ?? "", doctorRestrictions: screening?.doctorRestrictions ?? "",
      pushVariant: tests?.upperBodyPush.variant ?? "", pushReps: text(tests?.upperBodyPush.reps),
      chairReps: text(tests?.lowerBody.reps), plankVariant: tests?.coreEndurance.variant ?? "",
      plankSeconds: text(tests?.coreEndurance.seconds), walkMinutes: text(tests?.cardio.minutes),
      walkEndHeartRate: text(tests?.cardio.endHeartRate),
    },
  };
}

/** Cần thận trọng thì bỏ cách làm chuẩn đã chọn từ trước, để khách chọn lại cách nhẹ hơn. */
export function lighter(values: Values, light: boolean): Values {
  if (!light) return values;
  return {
    ...values, pushVariant: values.pushVariant === "standard" ? "" : values.pushVariant,
    plankVariant: values.plankVariant === "full" ? "" : values.plankVariant,
  };
}

export function findProblems(step: Step, values: Values): Problems {
  const found: Problems = {};
  const blank = (key: NumberKey) => !values[key].trim();
  function number(key: NumberKey, required = false) {
    const { label, min, max } = numbers[key];
    if (required && blank(key)) found[key] = "Vui lòng nhập " + label.toLowerCase() + ".";
    else if (invalidNumber(values[key], numbers[key])) found[key] = label + " cần từ " + min + " đến " + max + ".";
  }
  function choice(key: "gender" | "currentlyTraining" | "trainingExperience" | "primaryGoal", message: string) {
    if (!values[key]) found[key] = message;
  }
  if (step === 1) {
    if (!values.consent) found.consent = "Bạn cần đồng ý lưu thông tin sức khỏe để tiếp tục.";
  } else if (step === 2) {
    choice("gender", "Vui lòng chọn giới tính.");
    (["age", "heightCm", "weightKg"] as const).forEach(key => number(key, true));
    (["waistCm", "hipCm", "restingHeartRate", "sleepHours"] as const).forEach(key => number(key));
    choice("currentlyTraining", "Vui lòng chọn tình trạng tập hiện tại.");
    choice("trainingExperience", "Vui lòng chọn kinh nghiệm tập.");
    (["trainingDaysPerWeek", "sessionDurationMinutes"] as const).forEach(key => number(key));
    choice("primaryGoal", "Vui lòng chọn mục tiêu.");
  } else {
    if (!blank("pushReps") && !values.pushVariant) found.pushVariant = "Vui lòng chọn cách hít đất bạn đã làm.";
    number("pushReps");
    number("chairReps");
    if (!blank("plankSeconds") && !values.plankVariant) found.plankVariant = "Vui lòng chọn cách plank bạn đã làm.";
    number("plankSeconds");
    number("walkMinutes", !blank("walkEndHeartRate"));
    number("walkEndHeartRate", !blank("walkMinutes"));
  }
  return found;
}

export const hasTest = (values: Values) =>
  [values.pushReps, values.chairReps, values.plankSeconds, values.walkMinutes].some(value => value.trim());

export function toRequest(step: Step, values: Values): SelfAssessmentDraftRequest {
  const number = (key: NumberKey) => numberValue(values[key], numbers[key].integer);
  if (step === 1) {
    const { painLevel, painLocation, warningSigns } = values;
    return {
      step, consent: { allowDataStorage: true },
      screening: {
        hasPainNow: painLevel > 0, painLevel, painLocation: painLevel > 0 ? painLocation : [], warningSigns,
        injuries: values.injuries, currentConditions: values.currentConditions, surgeries: values.surgeries,
        medications: values.medications, doctorRestrictions: values.doctorRestrictions,
      },
    };
  }
  if (step === 2) return {
    step,
    profile: {
      age: number("age"), gender: values.gender, heightCm: number("heightCm"), weightKg: number("weightKg"),
      waistCm: number("waistCm"), hipCm: number("hipCm"), restingHeartRate: number("restingHeartRate"),
      sleepHours: number("sleepHours"), stressLevel: values.stressLevel, workActivityLevel: values.workActivityLevel,
    },
    training: {
      currentlyTraining: values.currentlyTraining === "yes", trainingExperience: values.trainingExperience,
      trainingDaysPerWeek: number("trainingDaysPerWeek"), sessionDurationMinutes: number("sessionDurationMinutes"),
      breakDuration: values.breakDuration, primaryGoal: values.primaryGoal, equipment: values.equipment,
    },
  };
  const reps = number("pushReps");
  const chair = number("chairReps");
  const seconds = number("plankSeconds");
  const minutes = number("walkMinutes");
  return {
    step,
    tests: {
      upperBodyPush: { variant: reps === null ? "" : values.pushVariant, reps },
      lowerBody: { variant: chair === null ? "" : "standard", reps: chair },
      coreEndurance: { variant: seconds === null ? "" : values.plankVariant, seconds },
      cardio: { variant: minutes === null ? "" : "standard", minutes, endHeartRate: number("walkEndHeartRate") },
    },
  };
}
