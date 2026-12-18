import { z } from "zod";
import { successEnvelope } from "./common.js";

export const pushDeviceRequest = z.strictObject({
  expoPushToken: z.string().max(256).regex(/^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]+\]$/),
  platform: z.enum(["ios", "android"]),
});
export const pushDeviceResponse = successEnvelope(z.strictObject({ enabled: z.boolean() }));
export type PushDeviceRequest = z.infer<typeof pushDeviceRequest>;
