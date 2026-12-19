import {
  coachMealFeedResponse, coachMealResponse, coachMealReadResponse,
  commentResponse, commentThreadResponse, mealPhotoUrlResponse,
} from "@htcoaching/contracts";
import AuditLog from "../../models/AuditLog.js";
import {
  getCoachMeal, listCoachMeals, markCoachMealRead, requireCoachMeal,
} from "../../services/coachMealFeed.service.js";
import { createCoachingComment } from "../../services/coachingComment.service.js";
import { listCoachingComments } from "../../services/coachingCommentRead.service.js";
import { getMealPhotoUrl } from "../../services/mealPhoto.service.js";
import { commentView } from "./comments.v1.controller.js";
import { respond } from "./respond.js";

export const feed = respond(coachMealFeedResponse, req => listCoachMeals(req.coach, req.query));
export const detail = respond(coachMealResponse, req => getCoachMeal(req.coach, req.params.journalId));
export const markRead = respond(coachMealReadResponse, req => markCoachMealRead(req.coach, req.params.journalId));

export const photo = respond(mealPhotoUrlResponse, async req => {
  const { report } = await requireCoachMeal(req.coach, req.params.journalId);
  return getMealPhotoUrl({ actor: req.coach, photoId: req.params.photoId, coachReport: report });
});

async function commentTarget(req) {
  const { report } = await requireCoachMeal(req.coach, req.params.journalId, { comments: true });
  return { actor: req.coach, targetType: "daily_journal", targetId: String(report._id) };
}

const audit = (actor, action, clientId) => AuditLog.create({
  actorId: actor.id, actorRole: actor.role, action,
  targetType: "user", targetId: clientId, metadata: { targetType: "daily_journal" },
});

export const comments = respond(commentThreadResponse, async req => {
  const { items, capabilities, pagination, auditClientId } = await listCoachingComments({
    ...await commentTarget(req), page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 20),
  });
  await audit(req.coach, "read_coaching_comment_thread", auditClientId);
  return { items: items.map(commentView), canComment: capabilities.canComment, pagination };
});

export const addComment = respond(commentResponse, async (req, res) => {
  const { requestId, body } = req.body;
  const result = await createCoachingComment({ ...await commentTarget(req), requestId: requestId.toLowerCase(), body });
  await audit(req.coach, "write_coaching_comment", result.auditClientId);
  if (!result.idempotentReplay) res.status(201);
  return commentView(result.data);
});
