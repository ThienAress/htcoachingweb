import { randomUUID } from "node:crypto";
import sharp from "sharp";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as contracts from "@htcoaching/contracts";
import { setupTestDB, teardownTestDB, clearCollections, createTestApp, createTestUser, withAuth } from "../../../__tests__/setup.js";
import { MEAL_SCAN_ABUSE_LIMIT } from "../../../middlewares/aiRateLimit.js";
import { MAX_MEAL_SCAN_IMAGE_BYTES } from "../../../middlewares/mealScanImage.js";
import AiUsageRecord from "../../../models/AiUsageRecord.js";
import ServiceUsageBucket from "../../../models/ServiceUsageBucket.js";
import User from "../../../models/User.js";
import Order from "../../../models/Order.js";
import { meterGeminiUsage } from "../../../observability/aiUsageMeter.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import { consumeServiceUsage } from "../../../services/serviceUsageLedger.service.js";
import { resolveRequestServicePolicy } from "../../../services/serviceAccessPolicy.service.js";
import { analyzeMealImage } from "../../../services/mealScan.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import web from "../../mealScan.routes.js";
import { v1Router, v1ErrorHandler } from "../index.js";

vi.mock("../../../services/mealScan.service.js", async importOriginal => {
  const original = await importOriginal();
  return { ...original, analyzeMealImage: vi.fn(original.analyzeMealImage) };
});
vi.mock("../../../utils/safeLogger.js", () => ({ safeLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const app = createTestApp({ jsonLimit: "2mb" });
app.set("trust proxy", 1);
app.use("/api/v1", v1Router, v1ErrorHandler);
app.use("/api/meal-scans", web);
const scanPath = "/api/v1/meal-scans";
const quotaPath = "/api/v1/meal-scan-quotas/me";
let jpeg;
let member;
let access;
let ip = 0;
const auth = call => call.set("Authorization", "Bearer " + access).set("X-Forwarded-For", "192.0.2." + ip);
const getQuota = () => auth(request(app).get(quotaPath));
const quota = async () => contracts.mealScanQuotaResponse.parse((await getQuota()).body).data;
const start = (key = randomUUID()) => auth(request(app).post(scanPath)).set("Idempotency-Key", key);
const send = (call, data = jpeg, name = "meal.jpg") => call.field("providerDataUseAccepted", "true").attach("photo", data, name);
const scan = key => send(start(key));
const noCommerce = body => expect(JSON.stringify(body)).not.toMatch(/https?:|mua|nạp|nâng cấp|chọn gói|pricing/i);

beforeAll(async () => {
  await setupTestDB();
  jpeg = await sharp({ create: { width: 360, height: 480, channels: 3, background: "#965443" } }).jpeg().toBuffer();
});
beforeEach(async () => {
  ip++;
  vi.stubEnv("MEAL_SCAN_PROVIDER", "mock");
  vi.stubEnv("APP_MEAL_SCAN_ENABLED", "true");
  member = await createTestUser();
  access = (await createAppSession(member.user, { clientType: "android" })).data.accessToken;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  await clearCollections();
});
afterAll(teardownTestDB);

it("chỉ nhận Bearer, kiểm cờ trước khi đọc ảnh và lấy vai trò mới từ DB", async () => {
  const capabilities = () => auth(request(app).get("/api/v1/coach-capabilities")).set("X-App-Meal-Features", "1");
  expect((await capabilities()).body.data.mealScanEnabled).toBe(true);
  expect((await auth(request(app).get("/api/v1/coach-capabilities"))).body.data).not.toHaveProperty("mealScanEnabled");
  for (const call of [() => request(app).get(quotaPath), () => request(app).post(scanPath)]) {
    expect((await call()).status).toBe(401);
    expect((await withAuth(call(), member.accessToken)).status).toBe(401);
    expect((await withAuth(auth(call()), member.accessToken)).body.code).toBe("AUTH_MIXED_CREDENTIALS");
  }
  for (const flag of [undefined, "yes", "false"]) {
    vi.stubEnv("APP_MEAL_SCAN_ENABLED", flag);
    expect((await capabilities()).body.data.mealScanEnabled).toBe(false);
    for (const response of [await getQuota(), await start()]) {
      expect(response.status).toBe(403);
      expect(response.body.code).toBe("APP_MEAL_SCAN_DISABLED");
    }
  }
  vi.stubEnv("APP_MEAL_SCAN_ENABLED", "true");
  await User.updateOne({ _id: member.user.id }, { role: "trainer" });
  expect((await capabilities()).body.data.mealScanEnabled).toBe(false);
  expect((await getQuota()).status).toBe(403);
  expect((await scan()).status).toBe(403);
  expect(await ServiceUsageBucket.countDocuments()).toBe(0);
});

it("từ chối thiếu đồng ý, dữ liệu thừa, tệp giả, sai kiểu và quá cỡ trước khi trừ lượt", async () => {
  expect((await start().attach("photo", jpeg, "meal.jpg")).status).toBe(400);
  expect((await send(start("abc"))).status).toBe(400);
  expect((await send(start().field("tier", "trainer"))).status).toBe(400);
  for (const ingredients of ["{", "null", '[{"name":"Dầu","grams":3001}]']) {
    expect((await send(start().field("declaredIngredients", ingredients))).status).toBe(400);
  }
  expect((await send(start(), jpeg, "meal.png")).status).toBe(400);
  expect((await send(start(), Buffer.from("invalid"))).status).toBe(400);
  expect((await send(start(), jpeg, "meal.gif")).status).toBe(400);
  expect((await send(start(), Buffer.alloc(MAX_MEAL_SCAN_IMAGE_BYTES + 1))).status).toBe(413);
  expect((await send(start()).attach("photo", jpeg, "extra.jpg")).status).toBe(400);
  expect(await ServiceUsageBucket.countDocuments()).toBe(0);
  expect(analyzeMealImage).not.toHaveBeenCalled();
});

it("dùng chung lượt thử web, chi phí, khai báo và chỉ trả trường hiển thị", async () => {
  const initial = await quota();
  expect(initial).toMatchObject({ remainingScans: 1, creditCost: 2, credits: { remaining: 20 }, trial: { remaining: 2 } });
  const response = await send(start().field("declaredIngredients", JSON.stringify([
    { name: "Dầu ăn", grams: 10 }, { name: "Gia vị chưa rõ", grams: 2 },
  ])));
  expect(response.status).toBe(200);
  expect(response.headers["cache-control"]).toMatch(/no-store/);
  const data = contracts.mealScanResponse.parse(response.body).data;
  expect(data.result.declaredIngredients).toMatchObject([{ includedInTotal: true, fat: { estimate: 10 } }, { includedInTotal: false }]);
  expect(data.result.items[0].label).toBe("Cơm trắng");
  expect(data.result).not.toHaveProperty("questions");
  expect(data.result).not.toHaveProperty("confidenceReasons");
  expect(data.quota).toEqual(await quota());
  expect(data.quota).toMatchObject({ remainingScans: 0, credits: { remaining: 18 }, trial: { remaining: 0 } });
  noCommerce(response.body);
  const limited = await scan();
  expect(limited.status).toBe(429);
  expect(limited.body.code).toBe("MEAL_SCAN_TRIAL_EXHAUSTED");
  expect(contracts.mealScanLimitError.parse(limited.body).meta.quota.remaining).toBe(0);
  noCommerce(limited.body);
  const onWeb = await withAuth(request(app).post("/api/meal-scans/analyze"), member.accessToken)
    .send({ image: "data:image/jpeg;base64," + jpeg.toString("base64"), providerDataUseAccepted: true });
  expect(onWeb.body.code).toBe("MEAL_SCAN_RATE_LIMITED");
  expect(onWeb.body.message).toContain("chọn gói");
  expect(analyzeMealImage).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(Object.values(safeLog).map(fn => fn.mock.calls))).not.toContain(jpeg.toString("base64"));
});

it("hoàn lượt thử khi thiếu credit trong pool chung", async () => {
  const { tier, policy } = await resolveRequestServicePolicy({ user: member.user }, "ai_credits");
  await consumeServiceUsage({ tier, policy, serviceKey: "ai_credits", actor: { kind: "user", userId: member.user.id }, cost: 19 });
  const response = await scan();
  expect(response.status).toBe(429);
  expect(response.body.code).toBe("MEAL_SCAN_CREDITS_INSUFFICIENT");
  expect(contracts.mealScanLimitError.parse(response.body).meta.credits.remaining).toBe(1);
  noCommerce(response.body);
  expect(await quota()).toMatchObject({ remainingScans: 0, trial: { remaining: 2 }, credits: { remaining: 1 } });
  expect(analyzeMealImage).not.toHaveBeenCalled();
});

it("đo chi phí, hoàn cả hai khoản khi lỗi nhà cung cấp và cho thử lại cùng khoá", async () => {
  const original = await quota();
  const key = randomUUID();
  analyzeMealImage.mockImplementationOnce(async () => {
    meterGeminiUsage("meal_scan", { promptTokens: 100, outputTokens: 10 });
    throw Object.assign(new Error("private-provider-text"), { status: 503, code: "MEAL_SCAN_PROVIDER_BUSY" });
  });
  const response = await scan(key);
  expect(response.status).toBe(503);
  expect(await quota()).toEqual(original);
  await vi.waitFor(async () => expect(await AiUsageRecord.findOne().lean()).toMatchObject({
    actorKind: "user", operation: "meal_scan", httpStatus: 503, gemini: { calls: 1 },
  }));
  expect(JSON.stringify([response.body, safeLog.error.mock.calls])).not.toMatch(/private-provider-text|base64/);
  expect((await scan(key)).status).toBe(200);
});

it.each([false, true])("chống trừ lặp kể cả khi gửi đồng thời, có gói %s", async entitled => {
  const { user } = member;
  if (entitled) await Order.create({
    userId: user.id, name: user.name, email: user.email, package: "PT", sessions: 4, totalSessions: 4, status: "approved",
  });
  const initial = await quota();
  if (entitled) expect(initial.trial).toBeNull();
  const key = randomUUID();
  const responses = await Promise.all([scan(key), scan(key)]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  expect((await scan(key.toUpperCase())).status).toBe(409);
  expect(analyzeMealImage).toHaveBeenCalledTimes(1);
  expect((await quota()).credits.remaining).toBe(initial.credits.remaining - 2);
});

it("giới hạn theo tài khoản ngay cả khi đã cạn lượt", async () => {
  expect((await scan()).status).toBe(200);
  for (let i = 1; i < MEAL_SCAN_ABUSE_LIMIT; i++) expect((await scan()).body.code).toBe("MEAL_SCAN_TRIAL_EXHAUSTED");
  const limited = await scan();
  expect(limited.status).toBe(429);
  expect(limited.body.code).toBe("MEAL_SCAN_ABUSE_RATE_LIMITED");
  expect(analyzeMealImage).toHaveBeenCalledTimes(1);
});

it("chặn kết quả sai cấu trúc kèm hoàn credit, giữ cách tính của web khi ảnh đã được phân tích", async () => {
  const initial = await quota();
  analyzeMealImage.mockResolvedValueOnce({ mealName: "Nội dung riêng" });
  const invalid = await scan();
  expect(invalid.status).toBe(500);
  expect(await quota()).toEqual(initial);
  expect(JSON.stringify([invalid.body, safeLog.error.mock.calls])).not.toContain("Nội dung riêng");
  analyzeMealImage.mockRejectedValueOnce(Object.assign(new Error("not food"), { code: "MEAL_SCAN_NO_FOOD", status: 422 }));
  const processed = await scan();
  expect(processed.status).toBe(422);
  expect(processed.body.code).toBe("MEAL_SCAN_NO_FOOD");
  expect((await quota()).remainingScans).toBe(0);
});

it("cùng UUID ở tài khoản khác độc lập, không dùng mã cũ để phân tích ảnh hay khai báo khác", async () => {
  const key = randomUUID();
  expect((await scan(key)).status).toBe(200);
  const next = await send(start(key).field("declaredIngredients", '[{"name":"Bơ","grams":5}]'));
  expect(next.status).toBe(409);
  expect(contracts.mealScanLimitError.parse(next.body).meta.quota.serviceKey).toBe("meal_scan");
  const other = await createTestUser({ email: "scan-second@example.com" });
  access = (await createAppSession(other.user, { clientType: "ios" })).data.accessToken;
  expect((await scan(key)).status).toBe(200);
  expect(analyzeMealImage).toHaveBeenCalledTimes(2);
});
