import { z } from "zod";
import { successEnvelope } from "./common.js";
import { f1PhaseReviewParams } from "./f1PhaseReviews.js";
import { f1PredictionStage } from "./f1Predictions.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const { phase } = f1PredictionStage.shape;
const view = z.enum(["front", "side"]);
const photo = z.strictObject({ id, createdAt: z.iso.datetime() }).nullable();
/** Vài số để đặt cạnh ảnh. Trống khi khách chưa đo. */
const numbers = z.strictObject({ weightKg: z.number().nullable(), waistCm: z.number().nullable() });

export const f1StagePhotosParams = f1PhaseReviewParams;
export const f1StagePhotoParams = f1PhaseReviewParams.extend({ view });
export const f1StagePhotoUrlParams = f1PhaseReviewParams.extend({ photo: z.enum([...view.options, "projected-front", "projected-side"]) });
export const f1StagePhotosResponse = successEnvelope(z.strictObject({
  stage: z.int().min(1), phase, weeks: z.number(),
  /** Khách đã đồng ý lưu ảnh ở khảo sát của lộ trình này. */
  consented: z.boolean(),
  /** Ảnh đầu giai đoạn. Giai đoạn 1 dùng luôn ảnh tư thế của khách. */
  photos: z.strictObject({ front: photo, side: photo }),
  projection: z.strictObject({
    /** `failed` là lượt gần nhất không tạo được, ảnh của lượt trước (nếu có) vẫn còn. */
    state: z.enum(["none", "working", "ready", "failed"]),
    front: id.nullable(), side: id.nullable(), used: z.int().min(0), limit: z.int().min(1),
    /** Vì sao lượt gần nhất không tạo được. */
    problem: z.enum(["busy", "rejected", "unavailable", "photos", "other"]).nullable(),
  }),
  now: numbers, expected: numbers,
}));
/** Tạo ảnh dự đoán chạy tiếp ở server, app đọc lại trạng thái. `again` là tạo lại khi đã có ảnh. */
export const f1StageProjectionRequest = z.strictObject({ requestId: z.uuidv4(), again: z.boolean() });

export type F1StagePhotoView = z.infer<typeof view>;
export type F1StagePhotoKind = z.infer<typeof f1StagePhotoUrlParams>["photo"];
export type F1StagePhotos = z.infer<typeof f1StagePhotosResponse>["data"];
export type F1StageProjectionRequest = z.infer<typeof f1StageProjectionRequest>;
