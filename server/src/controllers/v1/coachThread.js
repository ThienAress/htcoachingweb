import { commentResponse, commentThreadResponse } from "@htcoaching/contracts";
import AuditLog from "../../models/AuditLog.js";
import { createCoachingComment } from "../../services/coachingComment.service.js";
import { listCoachingComments } from "../../services/coachingCommentRead.service.js";
import { commentView } from "./comments.v1.controller.js";
import { respond } from "./respond.js";

/** Phần trao đổi của HLV về một buổi. `own` phải tự kiểm quyền rồi mới trả bản ghi. */
export function coachThread(targetType, own) {
  const target = async req => ({ actor: req.coach, targetType, targetId: String((await own(req))._id) });
  const audit = (actor, action, clientId) => AuditLog.create({
    actorId: actor.id, actorRole: actor.role, action,
    targetType: "user", targetId: clientId, metadata: { targetType },
  });
  const comments = respond(commentThreadResponse, async req => {
    const { items, capabilities, pagination, auditClientId } = await listCoachingComments({
      ...await target(req), page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 20),
    });
    await audit(req.coach, "read_coaching_comment_thread", auditClientId);
    return { items: items.map(commentView), canComment: capabilities.canComment, pagination };
  });
  const addComment = respond(commentResponse, async (req, res) => {
    const { requestId, body } = req.body;
    const result = await createCoachingComment({ ...await target(req), requestId: requestId.toLowerCase(), body });
    await audit(req.coach, "write_coaching_comment", result.auditClientId);
    if (!result.idempotentReplay) res.status(201);
    return commentView(result.data);
  });
  return { comments, addComment };
}
