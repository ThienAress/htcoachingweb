import {
  assistantCapabilitiesResponse, assistantConversationResponse, assistantListResponse, assistantReportResponse,
} from "@htcoaching/contracts";
import { canUseAppAssistant } from "../../config/appAiChat.js";
import { AI_CREDIT_COSTS } from "../../constants/serviceAccessPolicies.js";
import { appChatMessages, conversationTitle } from "../../services/ai/appChatPresentation.js";
import { listOwnedConversations, ownedConversation, recordAssistantFeedback } from "../../services/ai/ownedConversations.js";
import { respond } from "./respond.js";

export const capabilities = respond(assistantCapabilitiesResponse, req =>
  canUseAppAssistant(req.user) ? {
    enabled: true, cost: AI_CREDIT_COSTS.chat, searchExtra: AI_CREDIT_COSTS.smart_search_surcharge,
  } : { enabled: false });

export const list = respond(assistantListResponse, async req => {
  const items = await listOwnedConversations(req.user.id);
  return items.map(item => ({
    id: String(item._id), title: conversationTitle(item.title), updatedAt: item.updatedAt.toISOString(),
  }));
});

export const detail = respond(assistantConversationResponse, async req => {
  const item = await ownedConversation(req.user.id, req.params.id)
    .select("title messages._id messages.role messages.content messages.uiCard messages.feedback").lean();
  if (!item) throw Object.assign(new Error(), { status: 404, code: "AI_CONVERSATION_NOT_FOUND" });
  return { id: String(item._id), title: conversationTitle(item.title), messages: appChatMessages(item.messages) };
});

export const report = respond(assistantReportResponse, async req => {
  const recorded = await recordAssistantFeedback({
    userId: req.user.id, conversationId: req.params.id, messageId: req.body.messageId,
    feedback: "down", reportOnly: true,
  });
  if (!recorded) throw Object.assign(new Error(), { status: 404, code: "AI_MESSAGE_NOT_FOUND" });
  return { reported: true };
});
