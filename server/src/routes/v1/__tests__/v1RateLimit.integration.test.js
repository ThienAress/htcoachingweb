import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import {
  createTestApp, createTestUser, setupTestDB, teardownTestDB, withAuth,
} from "../../../__tests__/setup.js";
import {
  apiLimiter, globalLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter,
} from "../../../middlewares/rateLimit.js";
import { createAppSession } from "../../../services/authSessionApp.service.js";
import checkinRoutes from "../../checkin.routes.js";
import orderRoutes from "../../order.routes.js";
import { v1Router, v1ErrorHandler } from "../index.js";

const app = createTestApp();
app.set("trust proxy", 1);
app.use("/api", globalLimiter);
app.use("/api/orders", apiLimiter, orderRoutes);
app.use("/api/check-ins", apiLimiter, checkinRoutes);
app.use("/api/v1", v1Router, v1ErrorHandler);

const ip = "192.0.2.51";
const otherIp = "192.0.2.52";
const capabilitiesPath = "/api/v1/coach-capabilities";
const webPaths = ["/api/check-ins", "/api/orders"];
let admin, first, second;

const web = path => withAuth(request(app).get(path).set("X-Forwarded-For", ip), admin.accessToken);
const signIn = async user => {
  const { data } = await createAppSession(user, { clientType: "ios" });
  const send = (method, path, address) => request(app)[method](path)
    .set("X-Forwarded-For", address).set("Authorization", "Bearer " + data.accessToken);
  return {
    id: user.id,
    read: (address = ip) => send("get", capabilitiesPath, address),
    exercises: () => send("get", "/api/v1/exercises", ip),
    write: () => send("delete", "/api/v1/recipe-bookmarks/" + user.id, ip),
  };
};

beforeAll(async () => {
  await setupTestDB();
  admin = await createTestUser({ role: "admin" });
  first = await signIn((await createTestUser()).user);
  second = await signIn((await createTestUser()).user);
});
afterEach(async () => {
  for (const address of [ip, otherIp]) {
    await globalLimiter.resetKey(address);
    await apiLimiter.resetKey(address);
    await v1IpLimiter.resetKey(address);
  }
  for (const actor of [first, second]) {
    await v1ReadLimiter.resetKey(actor.id);
    await v1WriteLimiter.resetKey(actor.id);
  }
});
afterAll(teardownTestDB);

function expectLimit(response, max) {
  expect(response.status).toBe(429);
  expect(response.body).toEqual({
    success: false, code: "RATE_LIMITED", message: expect.stringMatching(/thử lại/),
  });
  expect(response.headers["ratelimit-policy"]).toBe(max + ";w=900");
  expect(response.headers["ratelimit-limit"]).toBe(String(max));
  expect(response.headers["ratelimit-remaining"]).toBe("0");
  expect(Number(response.headers["ratelimit-reset"])).toBeGreaterThan(0);
  expect(Number(response.headers["retry-after"])).toBeGreaterThan(0);
}

it("hết 120 lượt đọc theo tài khoản vẫn ghi được, tài khoản cùng IP và web vẫn đọc được", async () => {
  for (let i = 0; i < 120; i++) await first.read().expect(200);
  expectLimit(await first.read(), 120);
  expectLimit(await first.exercises(), 120);
  expectLimit(await first.read(otherIp), 120);
  await first.write().expect(200);
  await second.read().expect(200).expect("RateLimit-Remaining", "119");
  for (const path of webPaths) await web(path).expect(200);
});

it("hết 50 lượt ghi vẫn đọc được, tài khoản cùng IP và web vẫn còn lượt", async () => {
  for (let i = 0; i < 50; i++) await first.write().expect(200);
  expectLimit(await first.write(), 50);
  await first.read().expect(200).expect("RateLimit-Remaining", "119");
  await second.write().expect(200).expect("RateLimit-Remaining", "49");
  for (const path of webPaths) await web(path).expect(200);
});

it("hai đường web dùng chung 50 lượt mỗi IP, app vẫn đọc và ghi được", async () => {
  for (let i = 0; i < 50; i++) await web(webPaths[i % 2]).expect(200);
  for (const path of webPaths) {
    const limited = await web(path).expect(429);
    expect(limited.body).toEqual({ success: false, message: "Quá nhiều yêu cầu, vui lòng thử lại sau" });
  }
  await first.read().expect(200).expect("RateLimit-Remaining", "119");
  await first.write().expect(200).expect("RateLimit-Remaining", "49");
});

it("tính đủ 300 lượt theo IP trước khi kiểm token thiếu, sai định dạng hoặc sai chữ ký", async () => {
  const invalid = jwt.sign({ id: admin.user.id }, randomUUID());
  const anonymous = () => request(app).get(capabilitiesPath).set("X-Forwarded-For", ip);
  for (let i = 0; i < 100; i++) {
    await anonymous().expect(401);
    await anonymous().set("Authorization", "Bearer invalid").expect(401);
    await anonymous().set("Authorization", "Bearer " + invalid).expect(401);
  }
  await web("/api/orders").expect(429).expect("RateLimit-Policy", "300;w=900");
  // Tách trần chung để kiểm tra bộ đếm IP riêng của v1.
  await globalLimiter.resetKey(ip);
  expectLimit(await anonymous(), 300);
  expectLimit(await first.write(), 300);
  await web("/api/orders").expect(200);
  await first.read(otherIp).expect(200).expect("RateLimit-Remaining", "119");
});
