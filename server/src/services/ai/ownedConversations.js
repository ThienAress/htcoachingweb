import ChatConversation from "../../models/ChatConversation.js";

export const listOwnedConversations = userId => ChatConversation.find({ userId })
  .sort({ updatedAt: -1 })
  .limit(30)
  .select("_id title updatedAt lastMessageAt lastMessagePreview messageCount")
  .lean();

export const ownedConversation = (userId, id) => ChatConversation.findOne({ _id: id, userId });
