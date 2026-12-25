import { z } from "zod";
import { successEnvelope } from "./common.js";

const groups = z.array(z.string().min(1)).min(1);
const losses = z.strictObject({
  walletBalance: z.int().nonnegative(),
  packages: z.array(z.strictObject({ package: z.string(), sessions: z.int().positive() })),
  fitnessPlus: z.strictObject({ planTitle: z.string(), endDate: z.iso.datetime() }).nullable(),
});
export const deletionPreview = losses.extend({
  deletedGroups: groups,
  retainedGroups: groups,
  requiresRecentLogin: z.boolean(),
});
export const deleteAccountRequest = z.strictObject({
  confirm: z.literal(true),
  acknowledgedLosses: z.boolean(),
  /** Quyền lợi khách đang nhìn thấy lúc xác nhận. Khác với hiện tại thì máy chủ yêu cầu xem lại. */
  seenLosses: losses.optional(),
});
/** Lấy đúng phần quyền lợi từ bản xem trước để gửi kèm lời xác nhận. */
export const seenLossesOf = ({ walletBalance, packages, fitnessPlus }: z.infer<typeof losses>) => ({ walletBalance, packages, fitnessPlus });
export const deletionPreviewResponse = successEnvelope(deletionPreview);
export const deleteAccountResponse = successEnvelope(z.strictObject({ deleted: z.literal(true) }));
export type DeletionPreview = z.infer<typeof deletionPreview>;
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequest>;
