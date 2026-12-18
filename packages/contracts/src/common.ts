import { z } from "zod";

export const emptyInput = z.strictObject({});

export const successEnvelope = <T extends z.ZodType>(schema: T) =>
  z.strictObject({ success: z.literal(true), data: schema });

export const errorEnvelope = z.strictObject({
  success: z.literal(false),
  code: z.string().min(1),
  message: z.string().min(1),
});

export type ApiError = z.infer<typeof errorEnvelope>;
