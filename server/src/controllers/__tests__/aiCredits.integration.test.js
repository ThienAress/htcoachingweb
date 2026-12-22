import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { clearCollections, createTestApp, createTestUser, setupTestDB,
  teardownTestDB, withAuth } from "../../__tests__/setup.js";
import { getServiceAccessPolicy } from "../../constants/serviceAccessPolicies.js";
import ChatConversation from "../../models/ChatConversation.js";
import ServiceUsageBucket from "../../models/ServiceUsageBucket.js";
import { consumeServiceUsage } from "../../services/serviceUsageLedger.service.js";

vi.mock("../../utils/safeLogger.js", () => ({ safeLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const webPrompt = "Theo khuyến nghị mới nhất của WHO, người trưởng thành nên vận động bao nhiêu phút mỗi tuần? " +
  "Hãy trả lời kèm nguồn công khai cập nhật.";
const quote = "Adults should do at least 150–300 minutes of moderate-intensity aerobic physical activity.";
const answer = { segments: [{ text: "Người trưởng thành nên vận động 150–300 phút cường độ vừa mỗi tuần.",
  supports: [{ sourceId: "source_1", quote }] }] };
const streamTool = (name, args) => new Response([
  `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1",
    function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: "tool_calls" }] })}\n\n`,
  "data: [DONE]\n\n",
].join(""), { headers: { "Content-Type": "text/event-stream" } });
const streamText = (content) => new Response([
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: "stop" }] })}\n\n`,
  "data: [DONE]\n\n",
].join(""), { headers: { "Content-Type": "text/event-stream" } });
const configure = () => {
  const env = {
    APP_ENV: "staging", AI_PROVIDER: "deepseek", AI_STAGING_PROVIDER_TRIAL: "deepseek",
    AI_KB_RETRIEVAL_MODE: "llm_selection", DEEPSEEK_MODEL: "deepseek-v4.1-flash",
    DEEPSEEK_ENDPOINT_PROFILE: "vibi", DEEPSEEK_API_KEY: "d".repeat(32),
    AI_WEB_SEARCH_PROVIDER: "brave", BRAVE_SEARCH_API_KEY: "synthetic-key",
    MONGO_URI: "mongodb://localhost/htcoaching_staging", CLIENT_URL: "https://staging--htcoachingweb.netlify.app",
    PUBLIC_API_ORIGIN: "https://htcoachingweb-staging.onrender.com",
    ALLOWED_ORIGINS: "https://staging--htcoachingweb.netlify.app", BACKGROUND_JOBS_ENABLED: "false",
    EMAIL_DELIVERY_MODE: "disabled", F1_RETENTION_ENFORCE: "false",
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
};
const stubProviders = () => vi.stubGlobal("fetch", vi.fn(async (url, options) => {
  if (url === "https://api.search.brave.com/res/v1/llm/context") {
    return new Response(JSON.stringify({ grounding: { generic: [{
      url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity",
      title: "Physical activity", snippets: [quote],
    }] } }));
  }
  if (url === "https://vibi.top/v1/chat/completions") {
    const body = JSON.parse(options.body);
    if (body.tool_choice?.function?.name === "submit_grounded_answer") {
      return streamTool("submit_grounded_answer", answer);
    }
    return body.tools?.some((tool) => tool.function?.name === "search_knowledge")
      ? streamTool("search_knowledge", { query: webPrompt })
      : streamText("Chào bạn, mình là HT Assistant.");
  }
  throw new Error("Unexpected egress");
}));
const frames = (response) => response.text.split("\n\n")
  .filter((row) => row.startsWith("data: "))
  .map((row) => JSON.parse(row.slice(6)));
const lastQuota = (response) => frames(response).filter((frame) => frame.type === "quota").at(-1)?.quota;
const spendable = (quota) => Math.min(...quota.windows.map((window) => window.remaining));

let app;
const chat = (accessToken, body) =>
  withAuth(request(app).post("/api/ai/chat"), accessToken).send(body);
const guestChat = (session, body) => request(app).post("/api/ai/chat")
  .set("Cookie", ["csrfToken=test-csrf-token", `htAiGuest=${session}`])
  .set("X-CSRF-Token", "test-csrf-token")
  .send(body);
const remainingCredits = async (accessToken) => {
  const read = request(app).get("/api/ai/credits");
  const response = await (accessToken ? withAuth(read, accessToken) : read);
  expect(response.status).toBe(200);
  return spendable(response.body.data.quota);
};
const expectReplay = (response, remaining) => {
  expect(response.status).toBe(409);
  expect(response.body).toMatchObject({
    success: false,
    code: "SERVICE_USAGE_REQUEST_REPLAYED",
    message: "Yêu cầu này đã được xử lý. Vui lòng gửi câu hỏi mới.",
    meta: { quota: { serviceKey: "ai_credits", remaining } },
  });
  expect(fetch).not.toHaveBeenCalled();
};

beforeAll(async () => {
  await setupTestDB();
  configure();
  const { default: aiRoutes } = await import("../../routes/ai.routes.js");
  app = createTestApp();
  app.use("/api/ai", aiRoutes);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  configure();
  await clearCollections();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await teardownTestDB();
});

describe("AI credits", () => {
  it("reports the full credit budget and per-operation costs before any chat", async () => {
    const { accessToken } = await createTestUser();
    const response = await withAuth(request(app).get("/api/ai/credits"), accessToken);
    expect(response.status).toBe(200);
    expect(response.body.data.quota).toMatchObject({ serviceKey: "ai_credits", tier: "user" });
    // Policy user: 20 credit/24h + 80 credit/30 ngày.
    expect(response.body.data.quota.windows.map(({ limit, remaining }) => [limit, remaining]))
      .toEqual([[20, 20], [80, 80]]);
    expect(response.body.data.costs).toMatchObject({ chat: 1, smart_search_surcharge: 4, meal_scan: 2 });
  });

  it("charges one credit for a plain question", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    const response = await withAuth(request(app).post("/api/ai/chat"), accessToken)
      .send({ message: "Chào bạn", webSearch: false });
    expect(response.status).toBe(200);
    expect(spendable(lastQuota(response))).toBe(19);
  });

  it("charges five credits when smart search actually searches the web", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    const response = await withAuth(request(app).post("/api/ai/chat"), accessToken)
      .send({ message: webPrompt, webSearch: true });
    expect(response.status).toBe(200);
    expect(spendable(lastQuota(response))).toBe(15);
  });

  it("refunds the smart search surcharge when the question needs no web lookup", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    const response = await withAuth(request(app).post("/api/ai/chat"), accessToken)
      .send({ message: "Chào bạn", webSearch: true });
    expect(response.status).toBe(200);
    expect(spendable(lastQuota(response))).toBe(19);
    const credits = await withAuth(request(app).get("/api/ai/credits"), accessToken);
    expect(spendable(credits.body.data.quota)).toBe(19);
  });

  it("rejects smart search when credits cannot cover the surcharge and keeps the base credit", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    for (let index = 0; index < 4; index += 1) {
      const spent = await withAuth(request(app).post("/api/ai/chat"), accessToken)
        .send({ message: webPrompt, webSearch: true });
      expect(spent.status).toBe(200);
    }
    // 20 - 4 × 5 = 0 credit trong cửa sổ 24 giờ.
    const plain = await withAuth(request(app).post("/api/ai/chat"), accessToken)
      .send({ message: "Chào bạn", webSearch: false });
    expect(plain.status).toBe(429);
    expect(plain.body.code).toBe("AI_RATE_LIMITED");
    expect(spendable(plain.body.meta.quota)).toBe(0);
  });

  it("returns a dedicated code when only the smart search surcharge is unaffordable", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    for (let index = 0; index < 3; index += 1) {
      await withAuth(request(app).post("/api/ai/chat"), accessToken)
        .send({ message: webPrompt, webSearch: true });
    }
    // Còn 5 credit: dùng 2 câu thường còn 3, không đủ 5 cho Tìm kiếm thông minh.
    for (let index = 0; index < 2; index += 1) {
      await withAuth(request(app).post("/api/ai/chat"), accessToken)
        .send({ message: "Chào bạn", webSearch: false });
    }
    const rejected = await withAuth(request(app).post("/api/ai/chat"), accessToken)
      .send({ message: webPrompt, webSearch: true });
    expect(rejected.status).toBe(429);
    expect(rejected.body.code).toBe("AI_CREDITS_INSUFFICIENT_SMART_SEARCH");
    expect(spendable(rejected.body.meta.quota)).toBe(3);
  });

  it("gives guests their small IP-scoped credit budget without smart search surcharge", async () => {
    stubProviders();
    const response = await request(app).post("/api/ai/chat")
      .set("Cookie", ["csrfToken=test-csrf-token"])
      .set("X-CSRF-Token", "test-csrf-token")
      .send({ message: "Chào bạn", webSearch: true });
    expect(response.status).toBe(200);
    const quota = lastQuota(response);
    expect(quota).toMatchObject({ serviceKey: "ai_credits", tier: "guest", limit: 5 });
    expect(spendable(quota)).toBe(4);
  });
});

describe("Chat credit replays", () => {
  const requestId = "ec178da1-cc84-4eff-9c73-1dcbbd865e98";
  const plain = { message: "Chào bạn", requestId, webSearch: false };
  const search = { message: webPrompt, requestId, webSearch: true };
  const session = "0cdd19c5-bf62-4e8c-9794-e35ae250601b";

  it.each([
    { label: "base", first: plain, next: { ...plain, message: "Bài tập chân" }, remaining: 19 },
    { label: "base and web", first: search, next: { ...search, message: webPrompt + " Cảm ơn!" }, remaining: 15 },
    { label: "refunded web surcharge", first: { ...plain, webSearch: true }, next: search, remaining: 19 },
  ])("keeps the $label charge and rejects reuse after deletion", async ({ first, next, remaining }) => {
    stubProviders();
    const { accessToken } = await createTestUser();
    const original = await chat(accessToken, first);
    const { conversationId } = frames(original).at(-1);
    expect(conversationId).toBeTruthy();
    expect(fetch).toHaveBeenCalled();
    expect(await remainingCredits(accessToken)).toBe(remaining);
    fetch.mockClear();

    const duplicate = await chat(accessToken, next);
    expect(duplicate.status).toBe(200);
    expect(frames(duplicate).at(-1)).toEqual({ type: "done", conversationId, duplicate: true });
    expect(spendable(lastQuota(duplicate))).toBe(remaining);
    expect(fetch).not.toHaveBeenCalled();

    const deleted = await withAuth(request(app).delete(`/api/ai/conversations/${conversationId}`), accessToken);
    expect(deleted.status).toBe(200);
    expectReplay(await chat(accessToken, next), remaining);
    expect(await ChatConversation.countDocuments()).toBe(0);
    expect(await remainingCredits(accessToken)).toBe(remaining);
  });

  it("returns new reservations if the conversation outlives its original ledger entry", async () => {
    stubProviders();
    const { user, accessToken } = await createTestUser();
    const conversation = await ChatConversation.create({
      userId: user._id, title: "Câu hỏi trước", recentRequestIds: [requestId],
    });
    const duplicate = await chat(accessToken, search);
    expect(frames(duplicate).at(-1)).toMatchObject({ duplicate: true, conversationId: String(conversation._id) });
    expect(spendable(lastQuota(duplicate))).toBe(20);
    expect(await remainingCredits(accessToken)).toBe(20);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns only the new base reservation if the web key was already charged", async () => {
    stubProviders();
    const { user, accessToken } = await createTestUser();
    await consumeServiceUsage({
      serviceKey: "ai_credits", tier: "user", policy: getServiceAccessPolicy("ai_credits", "user"),
      actor: { kind: "user", userId: user._id }, operationKey: `${requestId}:web`, cost: 4,
    });
    expectReplay(await chat(accessToken, search), 16);
    expect(await remainingCredits(accessToken)).toBe(16);
    expect(await ChatConversation.countDocuments()).toBe(0);
  });

  it("charges each guest session on one IP and blocks a replay after its conversation expires", async () => {
    stubProviders();
    const first = await guestChat(session, plain);
    const { conversationId } = frames(first).at(-1);
    const other = await guestChat("d72d18c7-c40b-472e-80e4-97497e664319", plain);
    expect(other.status).toBe(200);
    expect(frames(other).at(-1).conversationId).not.toBe(conversationId);
    expect(await remainingCredits()).toBe(3);
    fetch.mockClear();
    const duplicate = await guestChat(session, plain);
    expect(frames(duplicate).at(-1)).toMatchObject({ duplicate: true, conversationId });
    await ChatConversation.deleteOne({ _id: conversationId });
    expectReplay(await guestChat(session, { ...plain, message: "Bài tập lưng" }), 3);
    expect(await ChatConversation.countDocuments()).toBe(1);
    expect(await remainingCredits()).toBe(3);
  });

  it("recognizes a guest charge recorded before keys were scoped to sessions", async () => {
    stubProviders();
    await guestChat(session, { message: "Chào bạn" });
    const { guestKey } = await ServiceUsageBucket.findOne({ actorKind: "guest" }).select("+guestKey");
    await consumeServiceUsage({
      serviceKey: "ai_credits", tier: "guest", policy: getServiceAccessPolicy("ai_credits", "guest"),
      actor: { kind: "guest", guestKey }, operationKey: requestId,
    });
    fetch.mockClear();
    expectReplay(await guestChat(session, plain), 3);
    expect(await remainingCredits()).toBe(3);
    expect(await ChatConversation.countDocuments()).toBe(1);
  });

  it("charges a retry with the same ID after a failed provider stream was refunded", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    fetch.mockResolvedValueOnce(new Response('data: {"choices":[{"delta":{"content":"Dở dang"}}]}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    }));
    const failed = await chat(accessToken, plain);
    expect(frames(failed).at(-1)).toMatchObject({ type: "error", retryable: true });
    expect(await remainingCredits(accessToken)).toBe(20);
    fetch.mockClear();
    const retried = await chat(accessToken, plain);
    expect(frames(retried).at(-1).type).toBe("done");
    expect(fetch).toHaveBeenCalled();
    expect(await remainingCredits(accessToken)).toBe(19);
  });

  it("cannot run a concurrent search on a missing conversation's refundable credits", async () => {
    stubProviders();
    const { accessToken } = await createTestUser();
    const collection = ChatConversation.collection;
    const update = collection.findOneAndUpdate.bind(collection);
    let concurrent;
    // Hold the first request after both reservations, before its missing conversation triggers a refund.
    const lookup = vi.spyOn(collection, "findOneAndUpdate").mockImplementationOnce(async (...args) => {
      concurrent = await chat(accessToken, search);
      return update(...args);
    });
    try {
      const missing = await chat(accessToken, { ...search, conversationId: "6612a0072d3eae8bcffd0012" });
      expect(missing.status).toBe(404);
      expectReplay(concurrent, 15);
      expect(await remainingCredits(accessToken)).toBe(20);
      expect(await ChatConversation.countDocuments()).toBe(0);
    } finally {
      lookup.mockRestore();
    }
  });
});
