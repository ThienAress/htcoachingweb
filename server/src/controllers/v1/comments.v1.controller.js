import { commentResponse, commentThreadResponse } from "@htcoaching/contracts";
import CoachingComment from "../../models/CoachingComment.js";
import CoachingCommentRevision from "../../models/CoachingCommentRevision.js";
import { createCoachingComment, editCoachingComment, removeCoachingComment } from "../../services/coachingComment.service.js";
import { commentError } from "../../services/coachingCommentAccess.service.js";
import { commentFingerprint } from "../../services/coachingCommentContent.service.js";
import { listCoachingComments } from "../../services/coachingCommentRead.service.js";
import { respond } from "./respond.js";

// Chỉ dùng quyền khách tại đây, kể cả khi khách cũng là HLV.
const customer = req => ({ id: req.user.id, role: "user" });
const keyFor = (id, revision) => commentFingerprint({ id: String(id), revision });
export const commentView = item => ({
  id: String(item._id), actorRole: item.actorRole, isMine: item.isMine, body: item.body,
  status: item.status, createdAt: item.createdAt.toISOString(), editedAt: item.editedAt?.toISOString() ?? null,
});
const commentDto = item => ({
  ...commentView(item),
  ...(item.isMine && item.status === "visible" ? { editKey: keyFor(item._id, item.revision) } : {}),
});

export const listComments = respond(commentThreadResponse, async req => {
  const { items, capabilities, pagination } = await listCoachingComments({
    actor: customer(req), targetType: req.params.targetType, targetId: req.params.targetId,
    page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 30),
  });
  return { items: items.map(commentDto), canComment: capabilities.canComment, pagination };
});

export const addComment = respond(commentResponse, async (req, res) => {
  const { targetType, targetId, requestId, body } = req.body;
  const result = await createCoachingComment({ actor: customer(req), targetType, targetId, requestId, body });
  if (!result.idempotentReplay) res.status(201);
  return commentDto(result.data);
});

const changeComment = command => respond(commentResponse, async req => {
  const actor = customer(req);
  const { commentId } = req.params;
  const { requestId, body, editKey } = req.body;
  const own = await CoachingComment.findOne({ _id: commentId, clientId: actor.id, actorId: actor.id })
    .select("revision").lean();
  if (!own) throw commentError(404, "Không tìm thấy nhận xét.", "COMMENT_NOT_FOUND");
  let expectedRevision = own.revision;
  if (editKey !== keyFor(own._id, expectedRevision)) {
    // Sau khi mất phản hồi, cho phép dịch vụ web kiểm tra lại lệnh cũ theo requestId.
    const replay = await CoachingCommentRevision.findOne({ commentId, actorId: actor.id, requestId })
      .select("revision").lean();
    if (!replay || editKey !== keyFor(own._id, replay.revision - 1)) {
      throw commentError(409, "Nhận xét đã thay đổi.", "STALE_COMMENT_REVISION");
    }
    expectedRevision = replay.revision - 1;
  }
  const result = await command({ actor, commentId, requestId, body, expectedRevision });
  return commentDto(result.data);
});

export const editComment = changeComment(editCoachingComment);
export const removeComment = changeComment(removeCoachingComment);
