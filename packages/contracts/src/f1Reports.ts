import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const lines = z.array(z.string());
const score = z.number().min(0).max(10).nullable();
const phase = z.enum(["pending_review", "phase_1", "phase_2", "phase_3", "phase_4", "phase_5"]);

/** Phân tích theo bộ luật NASM từ khảo sát và đánh giá thể chất. Câu chữ do máy chủ viết sẵn bằng tiếng Việt, không kèm mã. */
const report = z.strictObject({
  id: workoutParams.shape.id, createdAt: z.iso.datetime(),
  /** Khảo sát hoặc đánh giá đã đổi sau lần phân tích này. */
  outdated: z.boolean(),
  readiness: z.enum(["pending", "ready", "caution", "hold"]), pain: z.enum(["none", "mild", "moderate", "severe"]),
  goal: z.enum(["fat_loss", "weight_gain", "muscle_gain", "maintenance"]).nullable(),
  level: z.enum(["low", "below_average", "average", "good"]).nullable(),
  phase: phase.nullable(), headline: z.string(), conclusion: z.string(), reasons: lines, plan: lines, cautions: lines,
  chart: z.strictObject({ posture: score, strength: score, endurance: score, cardio: score }),
  highlights: lines, priorities: lines,
  review: z.strictObject({ health: lines, physical: lines, lifestyle: lines, nutrition: lines, risks: lines }),
  evidence: z.array(z.strictObject({
    label: z.string(), entries: z.array(z.strictObject({ name: z.string(), note: z.string(), result: z.string(), score })),
  })),
});

export const f1ReportResponse = successEnvelope(z.strictObject({
  /** Khách đã đồng ý cho hệ thống phân tích dữ liệu. */
  consented: z.boolean(), report: report.nullable(),
}));
/** `regenerate` tạo bản mới. Nếu không, dữ liệu chưa đổi thì trả bản đã có. */
export const f1ReportRequest = z.strictObject({ requestId: z.uuidv4(), regenerate: z.boolean() });

export type F1Report = z.infer<typeof report>;
export type F1ReportState = z.infer<typeof f1ReportResponse>["data"];
export type F1ReportRequest = z.infer<typeof f1ReportRequest>;
