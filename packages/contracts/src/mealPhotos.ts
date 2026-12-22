import { z } from "zod";
import { successEnvelope } from "./common.js";

export const mealPhotoKey = z.uuid();
export const mealPhotoParams = z.strictObject({ photoId: z.string().regex(/^[0-9a-f]{24}$/i) });
export const mealPhotoResponse = successEnvelope(mealPhotoParams);
export const mealPhotoUrlResponse = successEnvelope(z.strictObject({
  url: z.url({ protocol: /^https$/ }),
  expiresInSeconds: z.literal(300),
}));
export type MealPhotoLink = z.infer<typeof mealPhotoUrlResponse>["data"];
