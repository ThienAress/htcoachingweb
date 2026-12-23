import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  assistantCapabilitiesResponse, assistantConversationResponse, assistantEvent, assistantListResponse, errorEnvelope,
} from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import { canUseAppAssistant } from "../../../config/appAiChat.js";
import ChatConversation from "../../../models/ChatConversation.js";
import AiUsageRecord from "../../../models/AiUsageRecord.js";
import ServiceUsageBucket from "../../../models/ServiceUsageBucket.js";
import { meterGeminiUsage } from "../../../observability/aiUsageMeter.js";
import { appChatPresentation } from "../../../services/ai/appChatPresentation.js";
import { consumeServiceUsage, getServiceUsageQuota } from "../../../services/serviceUsageLedger.service.js";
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
const caps = async () => data(await f.send("get", "/ai-chat-capabilities"), assistantCapabilitiesResponse);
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

it("tắt mặc định, đọc vai trò từ DB, chặn cookie, trường thừa và quyền chưa cấp trước sổ lượt", async () => {
  const id = "a".repeat(24);
  await f.checkRoutes([
    ["get", "/ai-chat-capabilities"], ["get", "/ai-conversations"],
    ["get", "/ai-conversations/" + id], ["post", "/ai-messages"],
  ]);
  expect(await caps()).toEqual({ enabled: true, cost: 1, searchExtra: 4 });
  const access = () => f.send("get", "/coach-capabilities");
  expect((await access()).body.data).not.toHaveProperty("assistantEnabled");
  expect((await access().set("X-App-Assistant", "1")).body.data.assistantEnabled).toBe(true);
  for (const flag of [undefined, "1", "false", "tru"]) {
    expect(canUseAppAssistant(f.user, { APP_AI_CHAT_ENABLED: flag })).toBe(false);
  }
  vi.stubEnv("APP_AI_CHAT_ENABLED", undefined);
  expect(await caps()).toEqual({ enabled: false });
  expect((await access().set("X-App-Assistant", "1")).body.data.assistantEnabled).toBe(false);
  expect((await f.send("get", "/ai-conversations")).status).toBe(403);
  expect((await f.send("get", "/ai-conversations/" + id)).status).toBe(403);
  expect((await chat(request())).body.code).toBe("APP_AI_CHAT_DISABLED");
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  for (const extra of [{ context: {} }, { tools: [] }, { providerDataUseAccepted: false }]) {
    expect((await chat({ ...request(), ...extra })).status).toBe(400);
  }
  await f.user.constructor.updateOne({ _id: f.user.id }, { role: "trainer" });
  expect((await chat(request())).status).toBe(403);
  expect(await ServiceUsageBucket.countDocuments()).toBe(0);
  expect(provider).not.toHaveBeenCalled();
});

it("chỉ chủ hội thoại đọc và nối tiếp được, lọc lịch sử web và thẻ lạ", async () => {
  const item = await ChatConversation.create({
    userId: f.user.id, title: "Lịch tập", context: { page: "/private" },
    messages: [
      { role: "user", content: "Xem lịch sử" },
      { role: "tool", content: "bí mật", toolName: "check_wallet", uiCard: { cardType: "wallet", data: { balance: 100 } } },
      { role: "assistant", content: "Xem [bài tập](/exercises).\n[Mua credit](/wallet)" },
    ],
  });
  const path = "/ai-conversations/" + item.id;
  expect(await list()).toMatchObject([{ id: item.id, title: "Lịch tập" }]);
  const history = data(await f.send("get", path), assistantConversationResponse);
  expect(history.messages[1].card.kind).toBe("text");
  expect(history.messages[2].text).toBe("Xem bài tập.");
  expect(JSON.stringify(history)).not.toMatch(/wallet|balance|bí mật|private|credit|\/exercises/i);
  const other = await createTestUser({ email: "other-chat@example.com" });
  const send = await f.signIn(other.user);
  expect(data(await send("get", "/ai-conversations"), assistantListResponse)).toEqual([]);
  expect((await send("get", path)).status).toBe(404);
  expect((await send("post", "/ai-messages").send({ ...request(), conversationId: item.id })).status).toBe(404);
  expect(provider).not.toHaveBeenCalled();
  const end = frames(await chat({ ...request(), conversationId: item.id })).at(-1);
  expect(end).toMatchObject({ type: "done", conversationId: item.id });
});

it("stream tiếng Việt, trừ đúng một lượt, đo chi phí và không ghi nội dung vào log", async () => {
  const spies = ["log", "warn", "error", "info"].map(key => vi.spyOn(console, key).mockImplementation(() => {}));
  const body = request();
  const start = await remaining();
  const stream = frames(await chat(body));
  expect(stream.find(frame => frame.type === "quota").remaining).toBe(start - 1);
  expect(stream.filter(frame => frame.type === "text").map(frame => frame.content).join("")).toContain("hoa tím");
  const { conversationId } = stream.at(-1);
  const saved = await ChatConversation.findById(conversationId);
  expect(stream.at(-1).messageId).toBe(saved.messages.at(-1).id);
  expect(stream.at(-1)).toMatchObject({ type: "done", duplicate: false });
  expect(frames(await chat(body)).at(-1)).toEqual({ type: "done", duplicate: true, conversationId });
  expect(await remaining()).toBe(start - 1);
  expect(provider).toHaveBeenCalledTimes(1);
  await vi.waitFor(async () => expect(await AiUsageRecord.countDocuments({
    serviceKey: "ai_chat", operation: "chat", actorKind: "user", "gemini.promptTokens": 12,
  })).toBe(1));
  const logs = [...spies, ...Object.values(safeLog)].flatMap(spy => spy.mock.calls);
  expect(JSON.stringify(logs)).not.toMatch(/sen xanh|hoa tím/);
  expect(fetch).not.toHaveBeenCalled();
});

it("chặn hết lượt và phụ phí bằng sổ chung, chỉ gửi thông báo tiếng Việt", async () => {
  const policy = await credits();
  const balance = await remaining();
  await consumeServiceUsage({ ...policy, cost: balance - 1 });
  const limited = await chat({ ...request(), webSearch: true });
  expect(limited.status).toBe(429);
  expect(errorEnvelope.parse(limited.body).code).toBe("AI_CREDITS_INSUFFICIENT_SMART_SEARCH");
  expect(await remaining()).toBe(1);
  await consumeServiceUsage({ ...policy, cost: 1 });
  const empty = await chat(request());
  expect(empty.status).toBe(429);
  expect(errorEnvelope.parse(empty.body).message).toContain("hết lượt");
  expect(JSON.stringify([limited.body.message, empty.body.message])).not.toMatch(/mua|nạp|https?|credit|gia hạn/i);
  expect(provider).not.toHaveBeenCalled();
});

it("cảnh báo rồi khóa tạm như web, hoàn lượt và không gọi nhà cung cấp", async () => {
  const start = await remaining();
  const blocked = () => chat({ ...request(), message: "https://bit.ly/kiem-thu" });
  expect((await blocked()).status).toBe(400);
  expect((await blocked()).body.message).toContain("1 giờ");
  expect((await chat(request())).body.code).toBe("AI_CHAT_LOCKED");
  expect(await remaining()).toBe(start);
  expect(await list()).toEqual([]);
  expect(provider).not.toHaveBeenCalled();
});

it("lỗi giữa luồng hoàn lượt và có thể gửi lại an toàn", async () => {
  provider.mockImplementationOnce(async function* () {
    yield { type: "text", content: "Chưa trả lời xong" };
    throw new Error("Mẫu lỗi riêng tư");
  });
  const start = await remaining();
  const body = request();
  const failed = frames(await chat(body));
  expect(failed.at(-1)).toMatchObject({ type: "error", retryable: true });
  expect(JSON.stringify(failed)).not.toContain("Mẫu lỗi riêng tư");
  expect(await remaining()).toBe(start);
  expect(frames(await chat(body)).at(-1)).toMatchObject({ type: "done", duplicate: false });
  expect(await remaining()).toBe(start - 1);
});

it("lọc thẻ, đường dẫn và công cụ, trả chữ với loại thẻ chưa biết", () => {
  const { event, allowTool, text } = appChatPresentation;
  expect(allowTool("check_wallet")).toBe(false);
  expect(allowTool("unknown")).toBe(false);
  expect(text("Một câu trả lời\nMua [gói](/#pricing)\nhttps://example.com")).toBe("Một câu trả lời");
  expect(text("Nạp năng lượng bằng chuối.\nMua rau tươi.\nNạp thêm tiền vào ví.\nMua thêm lượt."))
    .toBe("Nạp năng lượng bằng chuối.\nMua rau tươi.");
  expect(text("## 1. Khởi động\n- **Squat**: 3 hiệp\n*Lớp 1:* đi bộ [nhanh](/exercises)"))
    .toBe("## 1. Khởi động\n- **Squat**: 3 hiệp\n*Lớp 1:* đi bộ nhanh");
  expect(text("Tập đều\nMu**a gó**i 12 buổi\nexam*ple*.com\nXem `/pricing`\n### <b>Thanh</b> toán")).toBe("Tập đều");
  const card = (cardType, data) => event({ type: "ui_card", cardType, data }).card;
  expect(card("tdee", { tdee: 2100, input: { age: 18 } }).rows).toEqual([
    { label: "Tiêu hao mỗi ngày (TDEE)", detail: "2100 kcal" },
  ]);
  expect(card("exercise", { exercises: [{ name: "Squat", url: "https://example.com" }] }).rows)
    .toEqual([{ label: "Squat", detail: "" }]);
  expect(card("exercise", { exercises: [{ name: "**Squat**", description: "## Giữ lưng" }] }).rows)
    .toEqual([{ label: "Squat", detail: "Giữ lưng" }]);
  expect(card("meal", { meals: [{ foods: [{ name: "Cơm", amountGrams: 120 }] }] }).rows[0].detail).toContain("120 g");
  expect(card("future", { action: "execute" }).kind).toBe("text");
  expect(card("workoutPlan", { plans: "bad" }).kind).toBe("text");
});
