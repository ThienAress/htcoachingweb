import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import request from "supertest";
import { clearCollections, createTestApp, createTestUser, setupTestDB,
  teardownTestDB, withAuth } from "../../__tests__/setup.js";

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
const remainingCredits = async (accessToken) => {
  const read = request(app).get("/api/ai/credits");
  const response = await (accessToken ? withAuth(read, accessToken) : read);
  expect(response.status).toBe(200);
  return spendable(response.body.data.quota);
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

it("số credit trong lượt trả lời TDEE phải khớp với số dư sau hoàn phụ phí", async () => {
  stubProviders();
  const { accessToken } = await createTestUser();
  const before = await remainingCredits(accessToken);
  const response = await chat(accessToken, { message: "Tính TDEE của tôi", webSearch: true });
  expect(response.status).toBe(200);
  expect(frames(response).at(-1).type).toBe("done");
  expect(fetch).not.toHaveBeenCalled();
  await vi.waitFor(async () => expect(await remainingCredits(accessToken)).toBe(before - 1));
  const after = await remainingCredits(accessToken);
  const lastShown = spendable(lastQuota(response));
  expect(lastShown).toBe(after);
});
