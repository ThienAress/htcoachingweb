/** Cách chấm bài test của khách F1. Máy chủ và app dùng chung, khớp với `client/src/utils/assessment*.js` trên web. */
export const f1VolumeMetrics = ["upperBodyPush", "upperBodyPull", "lowerBody", "coreStrength", "muscularEndurance", "coreEndurance"] as const;
export const f1ResultMetrics = ["cardioCapacity", "recoveryHeartRate"] as const;
export const f1Metrics = [...f1VolumeMetrics, ...f1ResultMetrics] as const;
export type F1VolumeMetric = (typeof f1VolumeMetrics)[number];
export type F1ResultMetric = (typeof f1ResultMetrics)[number];
export type F1Metric = F1VolumeMetric | F1ResultMetric;
export type F1Rating = "low" | "below_average" | "average" | "good";
export type F1Tier = "easy" | "standard" | "advanced";
export type F1TestMode = "reps" | "time";
export type F1Target = { setsMin: number; setsMax: number; valueMin: number; valueMax: number };

export const f1DefaultTargets: Record<F1TestMode, F1Target> = {
  reps: { setsMin: 2, setsMax: 3, valueMin: 8, valueMax: 10 }, time: { setsMin: 2, setsMax: 3, valueMin: 20, valueMax: 30 },
};
/** Làm tốt bài dễ chưa chứng tỏ nền khỏe bằng làm tốt bài khó. Bài riêng của HLV tính đủ. */
export const f1TierWeights: Record<F1Tier, number> = { easy: 0.7, standard: 0.85, advanced: 1 };
const minutesAndDrops: Record<F1ResultMetric, readonly [number, number]> = { cardioCapacity: [20, 30], recoveryHeartRate: [12, 25] };

const round1 = (value: number) => Math.round(value * 10) / 10;
const share = (value: number) => Math.min(Math.max(value, 0), 1);
/** 70% cho việc đạt mức tối thiểu, 30% cho phần vượt lên tới mức tối đa. */
function reach(value: number, min: number, max: number) {
  const bonus = value <= min ? 0 : max <= min ? 1 : share((value - min) / (max - min));
  return 0.7 * share(value / min) + 0.3 * bonus;
}

export const f1Rating = (score: number): F1Rating =>
  score < 4 ? "low" : score < 6 ? "below_average" : score < 8 ? "average" : "good";

export function scoreF1Volume(test: { mode: F1TestMode | null; sets: number | null; value: number | null; target?: F1Target | null }) {
  if (!test.mode || !test.sets || !test.value) return null;
  const { setsMin, setsMax, valueMin, valueMax } = test.target ?? f1DefaultTargets[test.mode];
  return round1(10 * (0.4 * reach(test.sets, setsMin, setsMax) + 0.6 * reach(test.value, valueMin, valueMax)));
}

export const scoreF1Result = (metric: F1ResultMetric, result: number | null) =>
  result ? round1(10 * reach(result, ...minutesAndDrops[metric])) : null;

/** Điểm của một mục là trung bình các bài đã có kết quả, đã nhân độ khó. */
export function gradeF1Metric(tests: readonly { tier: F1Tier | null; score: number | null }[]) {
  const scores = tests.flatMap(({ tier, score }) => score === null ? [] : [score * (tier ? f1TierWeights[tier] : 1)]);
  if (!scores.length) return { score: null, level: null };
  const score = round1(scores.reduce((sum, item) => sum + item, 0) / scores.length);
  return { score, level: f1Rating(score) };
}

const ratingScores: Record<F1Rating, number> = { low: 2, below_average: 4.5, average: 6.5, good: 9 };
type Posture = Partial<Record<string, string | null>>;
type Views = Record<string, { normal: boolean; signs: readonly string[] }>;

/** Mức chung: trung bình điểm các mục, cộng tư thế và nhịp tim nghỉ nếu có. Chưa có điểm nào thì trả null. */
export function gradeF1Overall({ scores, posture, overheadSquat, restingHeartRate: rate }: {
  scores: readonly (number | null)[]; posture: Posture; overheadSquat: Views; restingHeartRate: number | null;
}): F1Rating | null {
  const all = scores.filter(score => score !== null);
  if (!all.length) return null;
  const marks = Object.values(posture).filter(Boolean);
  const views = Object.values(overheadSquat);
  if (marks.length || views.some(({ normal, signs }) => normal || signs.length)) {
    const faults = marks.filter(mark => mark !== "normal").length + views.reduce((sum, { signs }) => sum + signs.length, 0);
    all.push(ratingScores[faults >= 7 ? "low" : faults >= 4 ? "below_average" : faults >= 2 ? "average" : "good"]);
  }
  if (rate && rate > 0) all.push(ratingScores[rate <= 65 ? "good" : rate <= 75 ? "average" : rate <= 85 ? "below_average" : "low"]);
  return f1Rating(all.reduce((sum, item) => sum + item, 0) / all.length);
}
