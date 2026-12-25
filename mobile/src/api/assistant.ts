import {
  aiMemoryConsentRequest, aiMemoryParams, aiMemoryRequest, aiMemoryResponse, assistantCapabilitiesResponse, assistantConversationParams, assistantConversationResponse,
  assistantEvent, assistantFeedbackRequest, assistantFeedbackResponse, assistantListResponse, assistantRemovedResponse,
  assistantRequest, type AiMemoryKind, type AiMemoryValue, type AssistantEvent, type AssistantFeedback, type AssistantRequest,
} from "@htcoaching/contracts";
import { ApiError, check, type Client } from "./client";

type Receive = (event: AssistantEvent) => void;
type Terminal = Extract<AssistantEvent, { type: "done" | "error" }>;
const interrupted = () => new ApiError("Phản hồi bị gián đoạn. Vui lòng thử lại.");

function parseLine(line: string) {
  if (!line.startsWith("data:")) return;
  try {
    const frame = assistantEvent.safeParse(JSON.parse(line.slice(5)));
    if (frame.success) return frame.data;
  } catch {
    // Không đưa dòng SSE, nội dung JSON hoặc lỗi phân tích vào nhật ký.
  }
  throw interrupted();
}

async function readEvents(response: Response, signal: AbortSignal, receive: Receive): Promise<Terminal> {
  if (!response.headers.get("content-type")?.startsWith("text/event-stream") || !response.body) {
    throw interrupted();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  // Chỉ giải mã khi nhận trọn dòng, kể cả khi ký tự tiếng Việt bị cắt giữa hai gói tin.
  const buffer = new Uint8Array(65536);
  let size = 0;
  let total = 0;
  let characters = 0;
  let conversationId: string | undefined;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel);
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (signal.aborted || chunk.done) break;
      total += chunk.value.length;
      if (total > 1024 * 1024) throw interrupted();
      for (const byte of chunk.value) {
        if (byte !== 10) {
          if (size >= buffer.length) throw interrupted();
          buffer[size++] = byte;
          continue;
        }
        const event = parseLine(decoder.decode(buffer.subarray(0, size)).trimEnd());
        size = 0;
        if (!event) continue;
        if ("conversationId" in event) {
          if (conversationId && event.conversationId !== conversationId) throw interrupted();
          conversationId = event.conversationId;
        }
        if (event.type === "done" || event.type === "error") return event;
        if (event.type === "text") {
          characters += event.content.length;
          if (characters > 20000) throw interrupted();
        }
        receive(event);
      }
    }
    throw interrupted();
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

export function createAssistantApi(request: Client) {
  const memories = "/ai-memories/me";
  const memoryPath = (kind: AiMemoryKind) => memories + "/" + check(aiMemoryParams.safeParse({ kind })).kind;
  return {
    memory: () => request(memories, aiMemoryResponse),
    async allowMemory(enabled: boolean) {
      const body = check(aiMemoryConsentRequest.safeParse({ enabled }));
      return request(memories, aiMemoryResponse, { method: "PUT", body });
    },
    clearMemory: () => request(memories, aiMemoryResponse, { method: "DELETE" }),
    async remember(kind: AiMemoryKind, value: AiMemoryValue) {
      const body = check(aiMemoryRequest.safeParse({ value }));
      return request(memoryPath(kind), aiMemoryResponse, { method: "PUT", body });
    },
    async forget(kind: AiMemoryKind) {
      return request(memoryPath(kind), aiMemoryResponse, { method: "DELETE" });
    },
    capabilities: () => request("/ai-chat-capabilities", assistantCapabilitiesResponse),
    list: () => request("/ai-conversations", assistantListResponse),
    async detail(id: string) {
      check(assistantConversationParams.safeParse({ id }));
      return request("/ai-conversations/" + id, assistantConversationResponse);
    },
    async remove(id: string) {
      check(assistantConversationParams.safeParse({ id }));
      return request("/ai-conversations/" + id, assistantRemovedResponse, { method: "DELETE" });
    },
    clear: () => request("/ai-conversations", assistantRemovedResponse, { method: "DELETE" }),
    async rate(id: string, messageId: string, feedback: AssistantFeedback) {
      check(assistantConversationParams.safeParse({ id }));
      const body = check(assistantFeedbackRequest.safeParse({ messageId, feedback }));
      return request("/ai-conversations/" + id + "/feedback", assistantFeedbackResponse, { method: "POST", body });
    },
    async send(input: AssistantRequest, signal: AbortSignal, receive: Receive) {
      const body = check(assistantRequest.safeParse(input));
      return request<Terminal>("/ai-messages", {
        readStream: (response, abort) => readEvents(response, abort, receive),
      }, { method: "POST", body, signal });
    },
  };
}
