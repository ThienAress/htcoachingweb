import { randomBytes, randomUUID } from "node:crypto";
import {
  meResponse, revokeOthersResponse, revokeSessionResponse, sessionsResponse,
} from "@htcoaching/contracts";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearCollections, createTestUser, setupTestDB, teardownTestDB,
  TEST_JWT_SECRET, withAuth, withRefreshCsrf,
} from "../../../__tests__/setup.js";
import { protect } from "../../../middlewares/auth.middleware.js";
import { optionalAuth } from "../../../middlewares/optionalAuth.js";
import { requestTelemetry } from "../../../middlewares/requestTelemetry.js";
import AuthSession from "../../../models/AuthSession.js";
import User from "../../../models/User.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../../observability/metrics.js";
import { createAuthSession } from "../../../services/authSession.service.js";
import { safeLog } from "../../../utils/safeLogger.js";
import authRoutes from "../../auth.routes.js";
import { defineRoute } from "../defineRoute.js";
import { v1Router } from "../index.js";

const app = express();
app.use(requestTelemetry);
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);
app.get("/api/example", protect, (_req, res) => res.sendStatus(200));
app.get("/api/example/optional", optionalAuth, (req, res) => res.json({ signedIn: Boolean(req.user) }));
app.use("/api/v1", v1Router);

const policies = express.Router();
for (const auth of ["public", "cookie", "bearer", "cookie|bearer"]) {
  defineRoute(policies, {
    method: "post", path: "/" + auth.replace("|", "-or-"), auth,
    validate: (_req, _res, next) => next(),
    handler: (req, res) => res.json({
      kind: req.authKind, user: req.user, hasSession: Boolean(req.authSessionId),
    }),
  });
}
app.use("/api/v1/test", policies);

const me = "/api/v1/me";
const devices = "/api/v1/auth/sessions";
const bearer = (call, access) => call.set("Authorization", "Bearer " + access);
const signed = (payload) => jwt.sign(payload, TEST_JWT_SECRET, { algorithm: "HS256", expiresIn: "15m" });
const webCookie = (call, access) => call.set("Cookie", ["accessToken=" + access]);
let web;
let mobile;
let appAccess;

beforeAll(setupTestDB);
beforeEach(async () => {
  vi.spyOn(safeLog, "info").mockImplementation(() => {});
  web = await createTestUser({ avatar: "pic.jpg" });
  const later = new Date(Date.now() + 3600000);
  mobile = await AuthSession.create({
    userId: web.user.id, clientType: "ios", familyId: randomUUID(), currentJti: randomUUID(),
    tokenDigest: randomBytes(32).toString("hex"), absoluteExpiresAt: later, idleExpiresAt: later,
  });
  appAccess = signed({
    id: web.user.id, sid: mobile.id, aud: "htcoaching-app", role: "admin",
    auth_time: Math.floor(mobile.createdAt.getTime() / 1000),
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  resetMetricsForTests();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("ranh giới xác thực web và ứng dụng", () => {
  it("chiếu chính xác DTO hồ sơ và đọc quyền hiện tại từ DB trên cả hai đường", async () => {
    expect(jwt.decode(web.accessToken).aud).toBe("htcoaching-web");
    await User.updateOne({ _id: web.user.id }, { role: "trainer" });
    for (const call of [withAuth(request(app).get(me), web.accessToken), bearer(request(app).get(me), appAccess)]) {
      const response = await call;
      expect(response.status).toBe(200);
      expect(meResponse.safeParse(response.body).success).toBe(true);
      expect(response.body).toEqual({ success: true, data: {
        id: web.user.id, name: web.user.name, email: web.user.email, avatar: "pic.jpg", role: "trainer",
      } });
    }
    const auth = await bearer(request(app).post("/api/v1/test/bearer"), appAccess);
    expect(auth.body).toEqual({
      kind: "bearer", user: { id: web.user.id, role: "trainer" }, hasSession: true,
    });
  });

  it("đường cũ bỏ qua Bearer và từ chối phiên ứng dụng trong cookie", async () => {
    expect((await bearer(request(app).get("/api/example"), appAccess)).status).toBe(401);
    expect((await webCookie(request(app).get("/api/example"), appAccess)).status).toBe(401);
    const optional = await bearer(request(app).get("/api/example/optional"), appAccess);
    expect(optional.body.signedIn).toBe(false);
    const both = bearer(withAuth(request(app).get("/api/example"), web.accessToken), appAccess);
    expect((await both).status).toBe(200);
    const misplaced = signed({ id: web.user.id, sid: mobile.id });
    expect((await webCookie(request(app).get("/api/example"), misplaced)).status).toBe(401);
    const old = signed({ id: web.user.id });
    expect((await webCookie(request(app).get(me), old)).status).toBe(200);
    expect(getMetricsSnapshot().counters["auth.access_web_without_aud"]).toBe(1);
  });

  it("từ chối thông tin đăng nhập trộn trước mọi loại chính sách", async () => {
    for (const route of ["cookie", "bearer", "cookie-or-bearer", "public"]) {
      const call = webCookie(request(app).post("/api/v1/test/" + route), web.accessToken);
      const mixed = await call.set("Authorization", "bad");
      expect(mixed.status).toBe(400);
      expect(mixed.body.code).toBe("AUTH_MIXED_CREDENTIALS");
    }
    expect((await request(app).get(me).set("Authorization", "Basic xyz")).status).toBe(401);
    expect((await request(app).post("/api/v1/test/public").set("Authorization", "Bearer")).status).toBe(401);
  });

  it("không dùng cookie hoặc access web để vào đường Bearer", async () => {
    const endpoint = "/api/v1/test/bearer";
    expect((await withAuth(request(app).post(endpoint), web.accessToken)).status).toBe(401);
    for (const bad of [
      web.accessToken, web.refreshToken, signed({ id: web.user.id, aud: "htcoaching-app" }),
      signed({ id: web.user.id, aud: "htcoaching-app", sid: jwt.decode(web.accessToken).sid }),
      signed({ id: web.user.id, sid: mobile.id }),
      signed({ id: web.user.id, sid: mobile.id, aud: ["htcoaching-app", "htcoaching-web"] }),
      jwt.sign({ id: web.user.id, sid: mobile.id, aud: "htcoaching-app" }, TEST_JWT_SECRET, { algorithm: "HS384" }),
    ]) {
      expect((await bearer(request(app).post(endpoint), bad)).status).toBe(401);
    }
    expect(getMetricsSnapshot().counters["auth.bearer_rejected"]).toBe(8);
  });

  it.each(["revokedAt", "idleExpiresAt", "absoluteExpiresAt"])("vô hiệu hóa Bearer khi %s đã qua", async (field) => {
    await AuthSession.updateOne({ _id: mobile.id }, { [field]: new Date(0) });
    expect((await bearer(request(app).get(me), appAccess)).status).toBe(401);
  });

  it("đòi CSRF cho mọi thao tác dùng cookie và giữ phiên ứng dụng khi thiếu", async () => {
    for (const route of ["cookie", "cookie-or-bearer"]) {
      const path = "/api/v1/test/" + route;
      expect((await webCookie(request(app).post(path), web.accessToken)).status).toBe(403);
      expect((await withAuth(request(app).post(path), web.accessToken)).status).toBe(200);
    }
    for (const path of [devices, devices + "/" + mobile.id]) {
      const response = await webCookie(request(app).delete(path), web.accessToken);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe("CSRF_TOKEN_MISSING");
    }
    expect((await bearer(request(app).get(me), appAccess)).status).toBe(200);
  });

  it("trả cùng danh sách phiên, đánh dấu đúng hiện tại và bảo vệ cả hai đường thu hồi", async () => {
    const browser = await withAuth(request(app).get(devices), web.accessToken);
    const phone = await bearer(request(app).get(devices), appAccess);
    expect(sessionsResponse.safeParse(browser.body).success).toBe(true);
    expect(sessionsResponse.safeParse(phone.body).success).toBe(true);
    const rows = (response) => response.body.data.sessions;
    expect(rows(phone).find((r) => r.current).id).toBe(mobile.id);
    expect(rows(browser).find((r) => r.current).clientType).toBe("web");
    expect(rows(phone).map((r) => r.id)).toEqual(rows(browser).map((r) => r.id));
    expect((await bearer(request(app).delete(devices + "/" + mobile.id), appAccess)).status).toBe(409);
    const wrong = await bearer(request(app).delete(devices + "/bad"), appAccess);
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe("SESSION_ID_INVALID");
    const other = await createTestUser({ email: "someone@example.invalid" });
    const path = devices + "/" + jwt.decode(other.accessToken).sid;
    expect((await bearer(request(app).delete(path), appAccess)).status).toBe(404);
    const bulk = await bearer(request(app).delete(devices), appAccess);
    expect(revokeOthersResponse.safeParse(bulk.body).success).toBe(true);
    expect(bulk.body).toEqual({ success: true, data: { revokedCount: 1 } });
    expect((await withAuth(request(app).get(me), web.accessToken)).status).toBe(401);
    const fresh = await createAuthSession(web.user);
    const single = await withAuth(request(app).delete(devices + "/" + mobile.id), fresh.accessToken);
    expect(revokeSessionResponse.safeParse(single.body).success).toBe(true);
    expect(single.body).toEqual({ success: true, data: { revoked: true } });
    expect((await bearer(request(app).get(me), appAccess)).status).toBe(401);
  });

  it("không xoay hoặc thu hồi phiên ứng dụng bằng đường cookie", async () => {
    await AuthSession.updateOne({ _id: jwt.decode(web.accessToken).sid }, { clientType: "android" });
    const cookies = ["refreshToken=" + web.refreshToken];
    const refresh = await withRefreshCsrf(request(app).post("/api/auth/refresh"), cookies);
    expect(refresh.status).toBe(403);
    await withRefreshCsrf(request(app).post("/api/auth/logout"), cookies);
    const saved = await AuthSession.findById(jwt.decode(web.accessToken).sid);
    expect(saved.revokedAt).toBeNull();
    expect(saved.currentJti === jwt.decode(web.refreshToken).jti).toBe(true);
  });

  it("ghi nhãn thao tác có giới hạn và không dùng dữ liệu nhận dạng", async () => {
    const response = await bearer(request(app).get(me), appAccess).set("X-App-Version", "1.2.3");
    expect(response.status).toBe(200);
    const labels = { apiVersion: "v1", operation: "me.read", authKind: "bearer", platform: "ios" };
    expect(safeLog.info).toHaveBeenCalledWith("http.request", expect.objectContaining({ ...labels, appVersion: "1.2.3" }));
    const routes = getMetricsSnapshot().httpRoutes;
    expect(Object.values(routes)).toContainEqual(expect.objectContaining(labels));
    const serialized = JSON.stringify([safeLog.info.mock.calls, routes]);
    for (const value of [web.user.email, web.user.id, mobile.id, appAccess]) {
      expect(serialized.includes(value)).toBe(false);
    }
  });
});
