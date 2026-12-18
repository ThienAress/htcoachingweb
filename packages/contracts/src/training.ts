import { z } from "zod";
import { successEnvelope } from "./common.js";

const count = z.int().nonnegative();
export const trainingQuery = z.strictObject({
  limit: z.string().regex(/^(?:[1-9][0-9]?|100)$/).optional(),
});
export const training = z.strictObject({
  packages: z.array(z.strictObject({
    package: z.string(),
    totalSessions: count.nullable(),
    sessions: count.nullable(),
  })),
  checkins: z.array(z.strictObject({
    package: z.string(),
    time: z.iso.datetime(),
    muscle: z.string(),
    note: z.string(),
    remainingSessions: count,
  })).max(100),
  total: count,
});
export const trainingResponse = successEnvelope(training);
export type Training = z.infer<typeof training>;
