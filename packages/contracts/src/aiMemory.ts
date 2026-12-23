import { z } from "zod";
import { successEnvelope } from "./common.js";

const entry = <const K extends string, const V extends readonly [string, ...string[]]>(kind: K, values: V) =>
  z.strictObject({ kind: z.literal(kind), value: z.enum(values), expiresAt: z.iso.datetime() });

// Chỉ nhận lựa chọn có sẵn, không có chữ tự do, nên không lưu được bệnh, dị ứng hay thông tin định danh.
export const aiMemoryKind = z.enum([
  "response_style", "training_environment", "preferred_workout_time", "dietary_style", "fitness_goal",
]);
export const aiMemoryParams = z.strictObject({ kind: aiMemoryKind });
export const aiMemoryConsentRequest = z.strictObject({ enabled: z.boolean() });
export const aiMemoryRequest = z.strictObject({
  value: z.enum([
    "concise", "balanced", "detailed", "home", "gym", "outdoors", "morning", "afternoon", "evening",
    "vegetarian", "vegan", "pescatarian", "fat_loss", "maintenance", "muscle_gain",
  ]),
});
export const aiMemoryResponse = successEnvelope(z.strictObject({
  enabled: z.boolean(),
  entries: z.array(z.discriminatedUnion("kind", [
    entry("response_style", ["concise", "balanced", "detailed"]),
    entry("training_environment", ["home", "gym", "outdoors"]),
    entry("preferred_workout_time", ["morning", "afternoon", "evening"]),
    entry("dietary_style", ["balanced", "vegetarian", "vegan", "pescatarian"]),
    entry("fitness_goal", ["fat_loss", "maintenance", "muscle_gain"]),
  ])).max(5),
}));

export type AiMemory = z.infer<typeof aiMemoryResponse>["data"];
export type AiMemoryEntry = AiMemory["entries"][number];
export type AiMemoryKind = z.infer<typeof aiMemoryKind>;
export type AiMemoryValue = z.infer<typeof aiMemoryRequest>["value"];
