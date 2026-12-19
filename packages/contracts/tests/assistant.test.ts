import { expect, it } from "vitest";
import { assistantRequest, assistantEvent, assistantConversationResponse } from "../src/index.js";

it("chỉ nhận câu hỏi đã đồng ý xử lý, khoá UUID v4 và lựa chọn tra cứu rõ ràng", () => {
  const body = {
    message: " Xin chào ", requestId: "69e82d57-9113-4a8f-aade-7cf12c4c26fc",
    webSearch: false, providerDataUseAccepted: true,
  };
  expect(assistantRequest.parse(body).message).toBe("Xin chào");
  for (const change of [
    { message: "  " }, { requestId: "x" }, { webSearch: null }, { providerDataUseAccepted: false },
    { context: {} }, { userId: "x" }, { tool: "x" }, { message: "a".repeat(8001) },
  ]) expect(assistantRequest.safeParse({ ...body, ...change }).success).toBe(false);
});

it("từ chối metadata nội bộ, thẻ có hành động và nội dung công cụ trong lịch sử", () => {
  const id = "a".repeat(24);
  const card = { kind: "exercise", title: "Bài tập", rows: [{ label: "Squat", detail: "" }] };
  expect(assistantEvent.safeParse({ type: "ui_card", card }).success).toBe(true);
  expect(assistantEvent.safeParse({ type: "ui_card", card: { ...card, url: "/" } }).success).toBe(false);
  expect(assistantEvent.safeParse({ type: "done", conversationId: id, duplicate: false, meta: {} }).success).toBe(false);
  expect(assistantConversationResponse.safeParse({
    success: true, data: { id, title: "Tập luyện", messages: [{ role: "tool", text: "x", card }] },
  }).success).toBe(false);
});
