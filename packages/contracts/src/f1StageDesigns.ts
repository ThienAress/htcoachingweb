import { z } from "zod";
import { successEnvelope } from "./common.js";
import { f1PredictionResponse, f1PredictionStage } from "./f1Predictions.js";

const { order, phase } = f1PredictionStage.shape;
const metric = f1PredictionStage.shape.metrics.element.shape.key;
const number = z.number().nullable();

/** Giới hạn của một giai đoạn HLV tự thiết kế, cùng số với web. */
export const f1StageLimits = { weeks: [4, 24], minutes: [15, 240], rows: 6, row: 200, text: 500, method: 60, note: 200 } as const;
export const f1StageSplits = ["full_body", "upper_lower", "push_pull", "push_pull_legs", "custom"] as const;
/** Khoảng HLV được phép chỉnh cho từng số dự kiến. */
export const f1OverrideRanges = {
  weightKg: [10, 300], bmi: [5, 90], waistCm: [30, 250], hipCm: [30, 250], bodyFatPercent: [2, 70], restingHeartRate: [30, 220],
} as const satisfies Record<z.infer<typeof metric>, readonly [number, number]>;
export const f1PlanMode = z.enum(["system", "trainer"]);

/** Một bản thiết kế. Khi đọc thì không chặn khoảng, vì phần điền sẵn lấy từ câu của hệ thống. */
function fields(strict: boolean) {
  const text = (max: number) => strict ? z.string().trim().max(max) : z.string();
  const rows = strict ? z.array(z.string().trim().min(1).max(f1StageLimits.row)).max(f1StageLimits.rows) : z.array(z.string());
  const whole = ([min, max]: readonly [number, number]) => strict ? z.int().min(min).max(max) : z.number();
  return z.strictObject({
    phase, weeks: whole(f1StageLimits.weeks), objective: text(f1StageLimits.text), reason: text(f1StageLimits.text),
    focus: rows, changes: rows, exit: rows,
    /** Bảy ngày từ thứ Hai, đúng là ngày có buổi tập. */
    days: z.array(z.boolean()).length(7), minutes: whole(f1StageLimits.minutes),
    /** `method` là tên HLV tự đặt, chỉ dùng khi `split` là `custom`. */
    split: z.enum(f1StageSplits), method: text(f1StageLimits.method), note: text(f1StageLimits.note),
    /** Số HLV chỉnh. Để trống là theo hệ thống. */
    overrides: z.strictObject(Object.fromEntries(Object.entries(f1OverrideRanges)
      .map(([key, [min, max]]) => [key, (strict ? z.number().min(min).max(max) : z.number()).nullable()])) as Record<z.infer<typeof metric>, typeof number>),
  });
}

export const f1StageDesignResponse = successEnvelope(z.strictObject({
  customer: z.strictObject({ name: z.string(), code: z.string() }),
  /** Việc cần làm trước khi tạo được dự đoán. `sources` là dữ liệu gốc của lộ trình đang có không còn đủ. */
  blocker: z.enum([...f1PredictionResponse.shape.data.shape.blocker.unwrap().options, "sources"]).nullable(),
  /** Cách dựng giai đoạn của khách, chỉ có sau khi đã tạo dự đoán. `switchFrom` là giai đoạn bắt đầu áp dụng nếu đổi, trống là không đổi được lúc này. */
  mode: z.strictObject({ current: f1PlanMode, locked: z.boolean(), switchFrom: order.nullable() }).nullable(),
  /** Giai đoạn HLV thiết kế hoặc sửa được lúc này. `systemWeeks` có khi hệ thống đề xuất ngắn hơn số tuần tối thiểu. */
  open: z.strictObject({
    order, revision: z.string().nullable(), saved: z.boolean(), suggested: phase.nullable(), systemWeeks: number, design: fields(false),
  }).nullable(),
  /** Các số dự kiến HLV đã chỉnh, kèm số hệ thống đề xuất ban đầu. */
  adjusted: z.array(z.strictObject({ order, key: metric, system: number })),
}));

const stage = z.string().regex(/^([1-9]|1\d|20)$/);
export const f1StageSuggestionQuery = z.strictObject({
  stage, phase, weeks: z.string().regex(/^([4-9]|1\d|2[0-4])$/), sessions: z.string().regex(/^[1-7]$/),
});
/** Phần hệ thống tính cho giai đoạn, số tuần và số buổi HLV đang chọn. */
export const f1StageSuggestionResponse = successEnvelope(z.strictObject({
  phase, weeks: z.number().nonnegative(), objective: z.string(), reason: z.string(),
  focus: z.array(z.string()), changes: z.array(z.string()), exit: z.array(z.string()),
  metrics: z.array(z.strictObject({ key: metric, now: number, expected: number })),
}));

/** Gửi lại cùng `requestId` thì không tạo thêm bản. `revision` là bản đang sửa, trống khi khách chưa có dự đoán. */
export const f1StageDesignRequest = z.strictObject({
  requestId: z.uuid({ version: "v4" }), stage: z.int().min(1).max(20), revision: z.string().max(40).nullable(), design: fields(true),
}).superRefine(({ design: { days, split, method } }, context) => {
  if (!days.some(Boolean)) context.addIssue({ code: "custom", path: ["design", "days"], message: "Chọn ít nhất 1 buổi tập mỗi tuần." });
  if (split === "custom" && !method) context.addIssue({ code: "custom", path: ["design", "method"], message: "Nhập tên phương pháp tập luyện." });
});
export const f1PlanModeRequest = z.strictObject({ mode: f1PlanMode });

export type F1StageDesignState = z.infer<typeof f1StageDesignResponse>["data"];
export type F1StageDesign = z.infer<typeof f1StageDesignRequest>["design"];
export type F1StageDesignRequest = z.infer<typeof f1StageDesignRequest>;
export type F1StageSuggestion = z.infer<typeof f1StageSuggestionResponse>["data"];
export type F1PlanMode = z.infer<typeof f1PlanMode>;
