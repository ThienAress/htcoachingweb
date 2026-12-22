import { journalDay } from "@htcoaching/contracts";
import { z } from "zod";
import {
  WELLNESS_SEMANTIC_OPTIONS,
  wellnessSemanticLabel,
  wellnessSemanticValue,
} from "../../utils/wellnessSemantics";

export {
  WELLNESS_SEMANTIC_OPTIONS,
  wellnessSemanticLabel,
  wellnessSemanticValue,
};

export const WELLNESS_SUBMISSION_FIELDS = [
  { key: "energy", label: "Năng lượng" },
  { key: "hunger", label: "Cảm giác đói" },
  { key: "stress", label: "Căng thẳng" },
  { key: "soreness", label: "Đau mỏi" },
  { key: "pain", label: "Mức đau" },
];

const hasSubmittedValue = (value) =>
  value !== "" && value !== null && value !== undefined;

export const getMissingWellnessFields = (values = {}) =>
  WELLNESS_SUBMISSION_FIELDS.filter(
    ({ key }) => !hasSubmittedValue(values[key]),
  );

const wellness = journalDay.shape.wellness.shape;
const optionalNumber = (field) =>
  z.preprocess(
    (value) => {
      if (value === "" || value === null || value === undefined) return null;
      const number = typeof value === "number" ? value : Number(value);
      return Number.isNaN(number) ? value : number;
    },
    field,
  );

export const wellnessFormSchema = z.object({
  sleepHours: optionalNumber(wellness.sleepHours),
  waterMl: optionalNumber(wellness.waterMl),
  steps: optionalNumber(wellness.steps),
  energy: optionalNumber(wellness.energy),
  hunger: optionalNumber(wellness.hunger),
  stress: optionalNumber(wellness.stress),
  soreness: optionalNumber(wellness.soreness),
  pain: optionalNumber(wellness.pain),
  painArea: wellness.painArea,
  sharedNote: journalDay.shape.sharedNote.unwrap(),
});

export const journalToWellnessValues = (journal) => ({
  sleepHours: journal?.wellness?.sleepHours ?? "",
  waterMl: journal?.wellness?.waterMl ?? "",
  steps: journal?.wellness?.steps ?? "",
  energy: journal?.wellness?.energy ?? "",
  hunger: journal?.wellness?.hunger ?? "",
  stress: journal?.wellness?.stress ?? "",
  soreness: journal?.wellness?.soreness ?? "",
  pain: journal?.wellness?.pain ?? "",
  painArea: journal?.wellness?.painArea || "",
  sharedNote: journal?.notes?.shared || "",
});

export const wellnessValuesToPatch = (
  values,
  { selfManaged = false } = {},
) => {
  const parsed = wellnessFormSchema.parse(values);
  return {
    wellness: {
      sleepHours: parsed.sleepHours,
      waterMl: parsed.waterMl,
      steps: parsed.steps,
      energy: parsed.energy,
      hunger: parsed.hunger,
      stress: parsed.stress,
      soreness: parsed.soreness,
      pain: parsed.pain,
      painArea: parsed.painArea.trim(),
    },
    notes: {
      shared: selfManaged ? "" : parsed.sharedNote.trim(),
    },
  };
};
