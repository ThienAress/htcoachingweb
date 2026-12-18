import { z } from "zod";
import { successEnvelope } from "./common.js";

const groups = z.array(z.string().min(1)).min(1);
export const deletionPreview = z.strictObject({
  walletBalance: z.int().nonnegative(),
  packages: z.array(z.strictObject({ package: z.string(), sessions: z.int().positive() })),
  fitnessPlus: z.strictObject({ planTitle: z.string(), endDate: z.iso.datetime() }).nullable(),
  deletedGroups: groups,
  retainedGroups: groups,
  requiresRecentLogin: z.boolean(),
});
export const deleteAccountRequest = z.strictObject({
  confirm: z.literal(true),
  acknowledgedLosses: z.boolean(),
});
export const deletionPreviewResponse = successEnvelope(deletionPreview);
export const deleteAccountResponse = successEnvelope(z.strictObject({ deleted: z.literal(true) }));
export type DeletionPreview = z.infer<typeof deletionPreview>;
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequest>;
