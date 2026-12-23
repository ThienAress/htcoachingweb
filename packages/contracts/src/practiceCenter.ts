import { z } from "zod";
import { successEnvelope } from "./common.js";

export const practiceScenario = z.enum(["order", "checkin", "journey"]);
// Người nhận luôn là email đăng nhập, app không gửi địa chỉ lên.
export const practiceEmailRequest = z.strictObject({ scenario: practiceScenario, requestId: z.uuidv4() });

const quota = z.strictObject({
  limit: z.int().nonnegative(), remaining: z.int().nonnegative(), resetAt: z.iso.datetime().nullable(),
});
export const practiceCenterResponse = successEnvelope(z.strictObject({
  recipient: z.string(),
  scenarios: z.array(z.strictObject({ key: practiceScenario, cost: z.int().positive() })),
  quota,
}));
export const practiceEmailResponse = successEnvelope(z.strictObject({ scenario: practiceScenario, quota }));

export type PracticeCenter = z.infer<typeof practiceCenterResponse>["data"];
export type PracticeScenario = z.infer<typeof practiceScenario>;
export type PracticeEmailRequest = z.infer<typeof practiceEmailRequest>;
