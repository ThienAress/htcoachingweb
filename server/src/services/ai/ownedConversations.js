import ChatConversation from "../../models/ChatConversation.js";

export const listOwnedConversations = userId => ChatConversation.find({ userId })
  .sort({ updatedAt: -1 })
  .limit(30)
  .select("_id title updatedAt lastMessageAt lastMessagePreview messageCount")
  .lean();

export const ownedConversation = (userId, id) => ChatConversation.findOne({ _id: id, userId });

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
