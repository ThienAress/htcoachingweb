import ChatConversation from "../../models/ChatConversation.js";

export const listOwnedConversations = userId => ChatConversation.find({ userId })
  .sort({ updatedAt: -1 })
  .limit(30)
  .select("_id title updatedAt lastMessageAt lastMessagePreview messageCount")
  .lean();

export const ownedConversation = (userId, id) => ChatConversation.findOne({ _id: id, userId });

// Máy chủ có thể tắt giữa lúc trả lời và để lại dấu "đang trả lời". Quá mười phút thì xem như đã dừng.
export const STREAM_STALE_MS = 10 * 60 * 1000;
const notAnswering = () => ({
  $or: [
    { activeStreamId: { $in: [null, ""] } },
    { activeStreamStartedAt: { $lt: new Date(Date.now() - STREAM_STALE_MS) } },
  ],
});

/** Trả "removed", "busy" khi trợ lý đang trả lời, hoặc "missing" khi không có hay của người khác. */
export async function removeOwnedConversation(userId, id) {
  const owned = { _id: id, userId };
  const { deletedCount } = await ChatConversation.deleteOne({ ...owned, ...notAnswering() });
  if (deletedCount) return "removed";
  return await ChatConversation.exists(owned) ? "busy" : "missing";
}

export async function clearOwnedConversations(userId) {
  // Chốt danh sách trước rồi mới kiểm, để cuộc trò chuyện vừa bắt đầu ở máy khác không bị xóa theo.
  const ids = await ChatConversation.distinct("_id", { userId });
  if (await ChatConversation.exists({ _id: { $in: ids }, $nor: [notAnswering()] })) return "busy";
  const { deletedCount } = await ChatConversation.deleteMany({ _id: { $in: ids }, userId, ...notAnswering() });
  return deletedCount < ids.length && await ChatConversation.exists({ _id: { $in: ids } }) ? "busy" : "removed";
}

// Báo cáo trên app đi vào cùng hàng đợi kiểm duyệt với phản hồi tiêu cực trên web.
export async function recordAssistantFeedback({ userId, conversationId, messageId, feedback, reportOnly = false }) {
  const owner = { _id: conversationId, userId };
  const target = { _id: messageId, role: "assistant" };
  const feedbackReview = {
    status: feedback === "down" ? "pending" : "none", reviewedBy: null, reviewedAt: null,
  };
  const result = await ChatConversation.updateOne({
    ...owner,
    messages: { $elemMatch: reportOnly ? { ...target, feedback: { $ne: "down" } } : target },
  }, {
    $set: {
      "messages.$[message].feedback": feedback,
      "messages.$[message].feedbackReview": feedbackReview,
    },
  }, {
    arrayFilters: [{ "message._id": messageId, "message.role": "assistant" }],
    runValidators: true,
  });
  if (result.matchedCount) return true;
  // Gửi lại sau khi mất mạng không mở lại báo cáo đã được quản trị viên xử lý.
  return reportOnly && !!await ChatConversation.exists({
    ...owner, messages: { $elemMatch: { ...target, feedback: "down" } },
  });
}
