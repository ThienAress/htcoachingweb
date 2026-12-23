import { TEST_METRIC_KEYS } from "./fitnessSelfAssessment/constants.js";

const iso = value => value ? new Date(value).toISOString() : null;
const pick = (source, keys, empty) => Object.fromEntries(keys.map(key => [key, source?.[key] ?? empty]));
const texts = value => Array.isArray(value) ? value.map(String) : [];
const span = value => ({ min: Number(value.min), max: Number(value.max) });

export function toDraftDto(doc) {
  if (!doc) return null;
  const { screening = {}, profile = {}, training = {}, tests = {} } = doc;
  return {
    id: String(doc.id), step: doc.draftStep, consented: doc.consent?.allowDataStorage === true,
    testPermission: doc.systemFlags?.testPermission ?? "full_test",
    screening: {
      hasPainNow: screening.hasPainNow === true, painLevel: screening.painLevel ?? 0,
      painLocation: [...screening.painLocation ?? []], warningSigns: [...screening.warningSigns ?? []],
      ...pick(screening, ["injuries", "currentConditions", "surgeries", "medications", "doctorRestrictions"], ""),
    },
    profile: {
      ...pick(profile, ["age", "heightCm", "weightKg", "waistCm", "hipCm", "restingHeartRate", "sleepHours"], null),
      ...pick(profile, ["gender", "stressLevel", "workActivityLevel"], ""),
    },
    training: {
      currentlyTraining: training.currentlyTraining === true,
      ...pick(training, ["trainingDaysPerWeek", "sessionDurationMinutes"], null),
      ...pick(training, ["trainingExperience", "breakDuration", "primaryGoal", "equipment"], ""),
    },
    tests: {
      upperBodyPush: { variant: tests.upperBodyPush?.variant ?? "", reps: tests.upperBodyPush?.reps ?? null },
      lowerBody: { variant: tests.lowerBody?.variant ?? "", reps: tests.lowerBody?.reps ?? null },
      coreEndurance: { variant: tests.coreEndurance?.variant ?? "", seconds: tests.coreEndurance?.seconds ?? null },
      cardio: { variant: tests.cardio?.variant ?? "", ...pick(tests.cardio, ["minutes", "endHeartRate"], null) },
    },
  };
}

function toPlan(value) {
  const { startPhase, weeklyPlan, resistance, cardio, nutrition, recovery, dailyActivity } = value;
  return {
    phase: startPhase.label.replace(" · ", ", ").replace(" - ", ": "), reasons: texts(startPhase.reasons), trainingStatus: value.trainingStatus,
    daysPerWeek: weeklyPlan.daysPerWeek, daysRange: span(weeklyPlan.recommendedRange), split: weeklyPlan.split,
    sessionTips: texts(weeklyPlan.sessionTips),
    sets: span(resistance.setsPerExercise), reps: span(resistance.repRange), rir: span(resistance.rir),
    restSeconds: span(resistance.restSeconds), weeklySets: span(resistance.weeklySetsPerMuscle),
    cardioMinutes: span(cardio.weeklyMinutes), cardioIntensity: cardio.intensity, cardioNote: cardio.intensityNote,
    heartRate: cardio.heartRateZones
      ? { moderate: span(cardio.heartRateZones.moderate), vigorous: span(cardio.heartRateZones.vigorous) } : null,
    proteinPerKg: span(nutrition.proteinGPerKg), energy: nutrition.energyAdjustment,
    proteinPerDay: nutrition.proteinGramsPerDay ? span(nutrition.proteinGramsPerDay) : null,
    nutritionCautions: texts(nutrition.cautions), sleepHours: span(recovery.sleepTargetHours),
    recoveryNotes: texts(recovery.notes), steps: span(dailyActivity.stepsTarget),
    focus: value.focusAreas.map(area => ({ metric: area.metric, level: area.level ?? null, exercises: texts(area.exercises) })),
  };
}

export function toCompletedDto(doc) {
  if (!doc) return null;
  const { scoring, recommendation } = doc.result;
  return {
    id: String(doc.id), completedAt: iso(doc.completedAt),
    result: {
      level: scoring.overallLevel ?? null,
      metrics: TEST_METRIC_KEYS.map(metric => ({ metric, ...scoring.metrics?.[metric] }))
        .filter(row => Number.isFinite(row.value))
        .map(row => ({
          metric: row.metric, exercise: row.exercise, variant: row.variant ?? "", value: row.value,
          vo2max: Number.isFinite(row.vo2max) ? row.vo2max : null, level: row.level ?? null, note: row.note ?? "",
        })),
      insights: (recommendation.insights ?? []).map(row => pick(row, ["key", "label", "value", "status", "message"], "")),
      cautions: texts(recommendation.cautions), references: texts(recommendation.references),
      plan: recommendation.mode === "hold" ? null : toPlan(recommendation),
    },
  };
}

export function toStateDto({ canWrite, draft, latestCompleted, retest }) {
  return {
    canWrite, draft: toDraftDto(draft), latest: toCompletedDto(latestCompleted),
    consented: (draft ?? latestCompleted)?.consent?.allowDataStorage === true,
    retestDays: retest.recommendedAfterDays, retestAt: iso(retest.nextEligibleAt), retestEarly: retest.isEarly,
  };
}
