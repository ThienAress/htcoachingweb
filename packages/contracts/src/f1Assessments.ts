import { z } from "zod";
import { successEnvelope } from "./common.js";
import { f1Metrics, f1ResultMetrics, f1VolumeMetrics } from "./f1Scoring.js";

const rating = z.enum(["low", "below_average", "average", "good"]);
const tier = z.enum(["easy", "standard", "advanced"]);
const mode = z.enum(["reps", "time"]);
const target = z.strictObject({
  setsMin: z.int().min(1).max(20), setsMax: z.int().min(1).max(20), valueMin: z.int().min(1).max(3600), valueMax: z.int().min(1).max(3600),
}).refine(({ setsMin, setsMax, valueMin, valueMax }) => setsMin <= setsMax && valueMin <= valueMax);

const keyed = <K extends string, S extends z.ZodType>(keys: readonly K[], schema: S) =>
  Object.fromEntries(keys.map(key => [key, schema])) as Record<K, S>;

const postureSigns = {
  feetAnkles: z.enum(["normal", "pes_planus", "feet_turn_out", "mild_heel_rise"]),
  knees: z.enum(["normal", "knee_valgus", "knee_varus", "knee_hyperextension"]),
  lphc: z.enum(["normal", "anterior_pelvic_tilt", "posterior_pelvic_tilt", "pelvic_tilt_rotation"]),
  shouldersThoracic: z.enum(["normal", "rounded_shoulders", "elevated_shoulders", "thoracic_kyphosis", "asymmetrical_shoulders"]),
  headNeck: z.enum(["normal", "forward_head_posture", "head_tilt_rotation"]),
};
const posture = z.strictObject(postureSigns);
/** `normal` là HLV đã nhìn góc đó và không thấy lỗi, khác với chưa đánh giá (không lỗi, không đánh dấu). */
const view = <T extends readonly [string, ...string[]]>(signs: T) =>
  z.strictObject({ normal: z.boolean(), signs: z.array(z.enum(signs)).max(signs.length) }).refine(({ normal, signs: found }) => !normal || !found.length);
const overheadSquat = z.strictObject({
  anterior: view(["feet_turn_out", "knees_move_inward", "knees_move_outward"]),
  lateral: view(["excessive_forward_lean", "low_back_arch", "low_back_round", "arms_fall_forward"]),
  posterior: view(["heel_rise", "pes_planus", "pelvic_shift"]),
});

/** `tier` null là bài riêng của HLV. `strict` là giới hạn khi ghi, còn khi đọc thì nhận cả số cũ ngoài khoảng. */
function tests(strict: boolean) {
  const whole = (max: number) => (strict ? z.int().min(1).max(max) : z.number()).nullable();
  const base = {
    name: strict ? z.string().trim().min(1).max(80) : z.string(), tier: tier.nullable(), notes: strict ? z.string().trim().max(500) : z.string(),
  };
  return {
    /** `value` là số lần hoặc số giây của mỗi hiệp, tùy `mode`. `target` null thì chấm theo chuẩn mặc định. */
    volume: z.strictObject({
      ...base, mode: mode.nullable(), sets: whole(20), value: whole(3600), target: (strict ? target : z.strictObject(target.shape)).nullable(),
    }),
    result: z.strictObject({ ...base, result: (strict ? z.number().min(1).max(600) : z.number()).nullable() }),
  };
}
const write = tests(true);
const saved = tests(false);
const distinct = (items: { name: string }[]) => new Set(items.map(({ name }) => name.toLowerCase())).size === items.length;
/** Mục để trống chỉ hợp lệ khi web đã lưu mức cho mục đó từ trước khi có danh sách bài. */
const metrics = z.strictObject({
  ...keyed(f1VolumeMetrics, z.array(write.volume).max(3).refine(distinct)),
  ...keyed(f1ResultMetrics, z.array(write.result).max(3).refine(distinct)),
});
const grade = { score: z.number().nullable(), level: rating.nullable() };
const guide = z.strictObject({
  reason: z.string(), dosage: z.string(), easy: z.array(z.string()), standard: z.array(z.string()), advanced: z.array(z.string()),
});

/** Điểm và mức luôn do máy chủ tính lại từ kết quả thô. `revision` là bản HLV đang xem, null khi khách chưa có đánh giá. */
export const f1AssessmentRequest = z.strictObject({
  revision: z.iso.datetime().nullable(), posture, overheadSquat, metrics, notes: z.string().trim().min(1).max(2000),
});
export const f1AssessmentResponse = successEnvelope(z.strictObject({
  permission: z.enum(["full_test", "modified_test", "hold_test"]).nullable(), restingHeartRate: z.number().nullable(),
  warnings: z.array(z.string()), rationale: z.array(z.string()), guides: z.strictObject(keyed(f1Metrics, guide)),
  saved: z.strictObject({
    revision: z.iso.datetime(), level: rating, notes: z.string(), overheadSquat,
    posture: z.strictObject(Object.fromEntries(Object.entries(postureSigns).map(([key, signs]) => [key, signs.nullable()])) as {
      [K in keyof typeof postureSigns]: z.ZodNullable<(typeof postureSigns)[K]>;
    }),
    metrics: z.strictObject({
      ...keyed(f1VolumeMetrics, z.strictObject({ ...grade, tests: z.array(saved.volume).max(3) })),
      ...keyed(f1ResultMetrics, z.strictObject({ ...grade, tests: z.array(saved.result).max(3) })),
    }),
  }).nullable(),
}));

export type F1Assessment = z.infer<typeof f1AssessmentResponse>["data"];
export type F1AssessmentRequest = z.infer<typeof f1AssessmentRequest>;
export type F1VolumeTest = F1AssessmentRequest["metrics"]["upperBodyPush"][number];
export type F1ResultTest = F1AssessmentRequest["metrics"]["cardioCapacity"][number];
