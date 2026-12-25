import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { assistantEvent, assistantListResponse } from "@htcoaching/contracts";
import ChatConversation from "../../../models/ChatConversation.js";
import { meterGeminiUsage } from "../../../observability/aiUsageMeter.js";
import { appChatPresentation } from "../../../services/ai/appChatPresentation.js";
import { getServiceUsageQuota } from "../../../services/serviceUsageLedger.service.js";
import { resolveRequestServicePolicy } from "../../../services/serviceAccessPolicy.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import { customerFixture, data } from "./customerFixture.js";

const provider = vi.hoisted(() => vi.fn());
vi.mock("../../../services/ai/providers/index.js", () => ({ llmStream: provider, providerName: "mock" }));
vi.mock("../../../services/ai/embedding.service.js", () => ({ searchKnowledgeBase: async () => [] }));
vi.mock("../../../utils/safeLogger.js", () => ({ safeLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const f = customerFixture();
const request = () => ({
  requestId: randomUUID(), message: "Xin chào trợ lý, mẫu sen xanh",
  webSearch: false, providerDataUseAccepted: true,
});
const chat = body => f.send("post", "/ai-messages").send(body);
const list = async () => data(await f.send("get", "/ai-conversations"), assistantListResponse);
const frames = res => {
  expect(res.status).toBe(200);
  expect(res.headers["content-type"]).toContain("text/event-stream");
  expect(res.headers["cache-control"]).toContain("no-store");
  return res.text.split("\n\n").filter(Boolean).map(line => assistantEvent.parse(JSON.parse(line.slice(6))));
};
async function credits() {
  const { tier, policy } = await resolveRequestServicePolicy({ user: f.user }, "ai_credits");
  return { serviceKey: "ai_credits", actor: { kind: "user", userId: f.user.id }, tier, policy };
}
const remaining = async () => (await getServiceUsageQuota(await credits())).remaining;

beforeEach(() => {
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  provider.mockReset().mockImplementation(async function* () {
    meterGeminiUsage("chat", { promptTokens: 12, outputTokens: 7 });
    yield { type: "text", content: "Chào bạn, mẫu hoa tím. Hôm nay bạn muốn tập gì?" };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("xóa lịch sử không được xóa lượt chat vừa bắt đầu trên thiết bị thứ hai", async () => {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  provider.mockImplementationOnce(async function* () {
    entered.resolve();
    await release.promise;
    yield { type: "text", content: "Hôm nay bạn muốn tập gì?" };
  });
  const before = await remaining();
  const original = ChatConversation.deleteMany.bind(ChatConversation);
  let incoming;
  const paused = vi.spyOn(ChatConversation, "deleteMany").mockImplementationOnce(async (...args) => {
    incoming = chat(request()).then(response => response);
    await Promise.race([entered.promise, incoming]);
    return original(...args);
  });
  try {
    const clearing = await f.send("delete", "/ai-conversations");
    release.resolve();
    const done = frames(await incoming).at(-1);
    const conversations = await list();
    const after = await remaining();
    expect(done.type).toBe("done");
    expect(after).toBe(before - 1);
    expect(conversations.some(item => item.id === done.conversationId)).toBe(true);
  } finally {
    release.resolve();
    paused.mockRestore();
  }
});
