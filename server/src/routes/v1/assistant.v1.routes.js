import {
  aiMemoryConsentRequest, aiMemoryParams, aiMemoryRequest,
  assistantConversationParams, assistantFeedbackRequest, assistantReportRequest, assistantRequest,
} from "@htcoaching/contracts";
import { canUseAppAssistant } from "../../config/appAiChat.js";
import { chatStream } from "../../controllers/ai.controller.js";
import { clearMemory, readMemory, removeMemory, saveMemory, setMemoryConsent } from "../../controllers/v1/aiMemory.v1.controller.js";
import { capabilities, clear, detail, list, remove, report, saveFeedback } from "../../controllers/v1/assistant.v1.controller.js";
import { prepareAiChatRequest } from "../../middlewares/aiChatRequest.js";
import { enforceAiCredits } from "../../middlewares/aiCredits.js";
import { ensureAiActor } from "../../middlewares/aiGuestSession.js";
import { aiChatLimiter } from "../../middlewares/aiRateLimit.js";
import { meterAiUsage } from "../../middlewares/aiUsageMeter.js";
import { v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { resolveServiceAccessTierMiddleware } from "../../middlewares/resolveServiceAccessTier.js";
import { appChatPresentation } from "../../services/ai/appChatPresentation.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const checkAccess = (req, res, next) => {
  if (canUseAppAssistant(req.user)) return next();
  return sendApiError(res, { status: 403, code: "APP_AI_CHAT_DISABLED" }, req.v1Operation, {
    fallbackMessage: "Trợ lý AI chưa bật cho tài khoản của bạn.",
  });
};

const conversationParams = {
  params: assistantConversationParams,
  paramsError: { success: false, code: "VALIDATION_FAILED", message: "Hãy chọn lại cuộc trò chuyện." },
};

const memoryParams = {
  params: aiMemoryParams,
  paramsError: { success: false, code: "VALIDATION_FAILED", message: "Lựa chọn này chưa hợp lệ. Hãy tải lại rồi chọn lại." },
};

const messages = {
  AI_CHAT_ABUSE_RATE_LIMITED: "Bạn gửi tin quá nhanh. Vui lòng thử lại sau.",
  AI_RATE_LIMITED: "Bạn đã dùng hết lượt hỏi hiện tại. Vui lòng quay lại sau khi hạn mức được làm mới.",
  AI_CREDITS_INSUFFICIENT_SMART_SEARCH: "Bạn chưa đủ lượt để tra cứu. Hãy tắt Tìm kiếm thông minh và gửi lại.",
  SERVICE_USAGE_UNAVAILABLE: "Chưa thể kiểm tra hạn mức. Vui lòng thử lại sau.",
};
const errors = {
  400: ["AI_MESSAGE_REJECTED", "Nội dung chưa phù hợp. Vui lòng diễn đạt lại để tránh bị tạm khóa."],
  403: ["AI_CHAT_LOCKED", "Tài khoản của bạn đang bị khóa tính năng trò chuyện."],
  404: ["AI_CONVERSATION_NOT_FOUND", "Không tìm thấy cuộc trò chuyện."],
  409: ["AI_CHAT_BUSY", "Cuộc trò chuyện đang xử lý một tin nhắn. Vui lòng thử lại sau."],
};

// Middleware web kết thúc sớm bằng JSON trước khi mở SSE. Chỉ gửi lỗi v1, bỏ metadata quota web.
const prepareAppStream = (req, res, next) => {
  req.aiChatPresentation = appChatPresentation;
  const json = res.json;
  res.json = function (body) {
    res.json = json;
    const status = res.statusCode;
    const action = res.locals.moderationAction;
    if (status === 400 && (action === "locked" || action === "banned")) {
      return sendApiError(res, { status, code: "AI_CHAT_LOCKED" }, req.v1Operation, {
        fallbackMessage: action === "locked"
          ? "Trò chuyện đã bị khóa trong 1 giờ do vi phạm quy tắc cộng đồng lần thứ hai."
          : "Tài khoản đã bị khóa tính năng trò chuyện do nhiều lần vi phạm quy tắc cộng đồng.",
      });
    }
    const [code, fallbackMessage] = Object.hasOwn(messages, body?.code)
      ? [body.code, messages[body.code]]
      : errors[status] ?? ["AI_CHAT_UNAVAILABLE", "Trợ lý AI đang bận. Vui lòng thử lại sau."];
    return sendApiError(res, { status, code }, req.v1Operation, { fallbackMessage });
  };
  return next();
};

export function registerAssistantRoutes(router) {
  defineRoute(router, {
    method: "get", path: "/ai-chat-capabilities", operation: "ai_chat.capabilities", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), handler: capabilities,
  });
  defineRoute(router, {
    method: "get", path: "/ai-conversations", operation: "ai_chat.list", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), afterValidate: [checkAccess], handler: list,
  });
  defineRoute(router, {
    method: "get", path: "/ai-conversations/:id", operation: "ai_chat.detail", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(conversationParams), afterValidate: [checkAccess], handler: detail,
  });
  defineRoute(router, {
    method: "delete", path: "/ai-conversations/:id", operation: "ai_chat.remove", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1(conversationParams), afterValidate: [checkAccess], handler: remove,
  });
  defineRoute(router, {
    method: "delete", path: "/ai-conversations", operation: "ai_chat.clear", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1(), afterValidate: [checkAccess], handler: clear,
  });
  defineRoute(router, {
    method: "post", path: "/ai-conversations/:id/reports", operation: "ai_chat.report", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ params: assistantConversationParams, body: assistantReportRequest }),
    afterValidate: [checkAccess], handler: report,
  });
  defineRoute(router, {
    method: "post", path: "/ai-conversations/:id/feedback", operation: "ai_chat.feedback", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ params: assistantConversationParams, body: assistantFeedbackRequest }),
    afterValidate: [checkAccess], handler: saveFeedback,
  });
  defineRoute(router, {
    method: "get", path: "/ai-memories/me", operation: "ai_memory.read", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1ReadLimiter,
    validate: validateV1(), afterValidate: [checkAccess], handler: readMemory,
  });
  defineRoute(router, {
    method: "put", path: "/ai-memories/me", operation: "ai_memory.consent", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ body: aiMemoryConsentRequest }), afterValidate: [checkAccess], handler: setMemoryConsent,
  });
  defineRoute(router, {
    method: "delete", path: "/ai-memories/me", operation: "ai_memory.clear", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1(), afterValidate: [checkAccess], handler: clearMemory,
  });
  defineRoute(router, {
    method: "put", path: "/ai-memories/me/:kind", operation: "ai_memory.save", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ ...memoryParams, body: aiMemoryRequest }), afterValidate: [checkAccess], handler: saveMemory,
  });
  defineRoute(router, {
    method: "delete", path: "/ai-memories/me/:kind", operation: "ai_memory.remove", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1(memoryParams), afterValidate: [checkAccess], handler: removeMemory,
  });
  defineRoute(router, {
    method: "post", path: "/ai-messages", operation: "ai_chat.send", auth: "bearer",
    limiter: v1IpLimiter, userLimiter: v1WriteLimiter,
    validate: validateV1({ body: assistantRequest }),
    afterValidate: [
      checkAccess, prepareAppStream, ensureAiActor, prepareAiChatRequest, resolveServiceAccessTierMiddleware,
      aiChatLimiter, enforceAiCredits("chat"), meterAiUsage("ai_chat"),
    ],
    handler: chatStream,
  });
}
