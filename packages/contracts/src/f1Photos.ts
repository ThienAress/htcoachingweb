import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
/** Góc chụp ảnh tư thế: mặt trước, mặt sau, mặt bên. */
const view = z.enum(["front", "back", "side"]);

export const f1PhotoParams = workoutParams.extend({ view });
export const f1PhotosResponse = successEnvelope(z.strictObject({
  /** Khách đã đồng ý lưu ảnh ở khảo sát mới nhất. */
  consented: z.boolean(),
  /** Mỗi góc tối đa một ảnh mới nhất. Xem ảnh bằng đường dẫn tạm ở `/url`. */
  photos: z.array(z.strictObject({ id, view, createdAt: z.iso.datetime() })).max(3),
}));

export type F1PhotoView = z.infer<typeof view>;
export type F1Photos = z.infer<typeof f1PhotosResponse>["data"];
