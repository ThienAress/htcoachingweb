import { z } from "zod";
import { successEnvelope } from "./common.js";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const requestId = z.uuidv4();
const body = z.string().max(2000).regex(/\S/);
const editKey = z.string().regex(/^[a-f\d]{64}$/);
export const commentTargetParams = z.strictObject({
  targetType: z.enum(["daily_journal", "coaching_day", "weekly_checkin", "workout_plan"]),
  targetId: id,
});
export const commentParams = z.strictObject({ commentId: id });
export const commentCreateRequest = commentTargetParams.extend({ requestId, body });
export const commentRemoveRequest = z.strictObject({ requestId, editKey });
export const commentEditRequest = commentRemoveRequest.extend({ body });

const comment = z.strictObject({
  id, actorRole: z.enum(["user", "trainer", "admin"]), isMine: z.boolean(), body: z.string(),
  status: z.enum(["visible", "removed"]), createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(), editKey: editKey.optional(),
});
export const commentResponse = successEnvelope(comment);
export const commentThreadResponse = successEnvelope(z.strictObject({
  items: z.array(comment).max(50), canComment: z.boolean(),
  pagination: z.strictObject({ page: z.int().positive(), limit: z.int().min(1).max(50), total: z.int().nonnegative() }),
}));
export type CoachingComment = z.infer<typeof comment>;
export type CommentTarget = z.infer<typeof commentTargetParams>;
export type CommentCreateRequest = z.infer<typeof commentCreateRequest>;
export type CommentEditRequest = z.infer<typeof commentEditRequest>;
export type CommentRemoveRequest = z.infer<typeof commentRemoveRequest>;
