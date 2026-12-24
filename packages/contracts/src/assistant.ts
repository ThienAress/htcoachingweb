import { z } from "zod";
import { successEnvelope } from "./common.js";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const title = z.string().min(1).max(120);
export const assistantConversationParams = z.strictObject({ id });
export const assistantCapabilitiesResponse = successEnvelope(z.discriminatedUnion("enabled", [
  z.strictObject({ enabled: z.literal(false) }),
  z.strictObject({ enabled: z.literal(true), cost: z.int().positive(), searchExtra: z.int().nonnegative() }),
]));
export const assistantListResponse = successEnvelope(z.array(z.strictObject({
  id, title, updatedAt: z.iso.datetime(),
})).max(30));

export const assistantRemovedResponse = successEnvelope(z.strictObject({ removed: z.literal(true) }));

// Thẻ chỉ mang dữ liệu hiển thị. Hành động và điều hướng do app quyết định.
export const assistantCard = z.strictObject({
  kind: z.enum([
    "tdee", "tdeeForm", "exercise", "meal", "workoutPlan", "trainingSchedule",
    "checkinHistory", "trainer", "gymInfo", "blogList", "webSources", "text",
  ]),
  title,
  rows: z.array(z.strictObject({
    label: title, detail: z.string().max(500),
  })).min(1).max(16),
});
export const assistantReportRequest = z.strictObject({ messageId: id });
export const assistantReportResponse = successEnvelope(z.strictObject({ reported: z.literal(true) }));
const feedback = z.enum(["up", "down"]);
// Đánh giá "down" vào cùng hàng đợi kiểm duyệt với báo cáo. null là bỏ đánh giá.
export const assistantFeedbackRequest = z.strictObject({ messageId: id, feedback: feedback.nullable() });
export const assistantFeedbackResponse = successEnvelope(assistantFeedbackRequest);
const message = z.strictObject({
  messageId: id.optional(),
  reported: z.boolean().optional(),
  // Chỉ có khi app gửi X-App-Answer-Feedback, để bản app cũ không gặp trường lạ.
  feedback: feedback.nullable().optional(),
  role: z.enum(["user", "assistant"]),
  // Câu trả lời có thể kèm dấu Markdown cho tiêu đề, chữ đậm, danh sách và bảng. Không có liên kết hay HTML.
  text: z.string().max(20000),
  card: assistantCard.nullable(),
});
export const assistantConversationResponse = successEnvelope(z.strictObject({
  id, title, messages: z.array(message).max(40),
}));
export const assistantRequest = z.strictObject({
  requestId: z.uuidv4(),
  conversationId: id.optional(),
  message: z.string().trim().min(1).max(8000),
  webSearch: z.boolean(),
  providerDataUseAccepted: z.literal(true),
});

// Mỗi trường data của sự kiện SSE chứa đúng một đối tượng JSON này.
export const assistantEvent = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("conversation"), conversationId: id }),
  z.strictObject({ type: z.literal("quota"), remaining: z.int().nonnegative() }),
  z.strictObject({ type: z.literal("text"), content: z.string().min(1).max(20000) }),
  z.strictObject({ type: z.enum(["tool_start", "tool_result"]) }),
  z.strictObject({ type: z.literal("ui_card"), card: assistantCard }),
  z.strictObject({ type: z.literal("done"), conversationId: id, duplicate: z.boolean(), messageId: id.optional() }),
  z.strictObject({ type: z.literal("error"), conversationId: id, retryable: z.boolean() }),
]);

export type AssistantCapabilities = z.infer<typeof assistantCapabilitiesResponse>["data"];
export type AssistantConversation = z.infer<typeof assistantConversationResponse>["data"];
export type AssistantSummary = z.infer<typeof assistantListResponse>["data"][number];
export type AssistantCard = z.infer<typeof assistantCard>;
export type AssistantFeedback = z.infer<typeof assistantFeedbackRequest>["feedback"];
export type AssistantRequest = z.infer<typeof assistantRequest>;
export type AssistantEvent = z.infer<typeof assistantEvent>;
