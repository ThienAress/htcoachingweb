import jwt from "jsonwebtoken";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearCollections, setupTestDB, teardownTestDB, TEST_JWT_SECRET,
  withRefreshCsrf,
} from "../../__tests__/setup.js";
import AuthSession from "../../models/AuthSession.js";
import { ensureCsrfCookie } from "../../middlewares/csrf.js";
import User from "../../models/User.js";
import { createAuthSession } from "../../services/authSession.service.js";
import { createOAuthState, generateOAuthNonce } from "../../utils/oauthState.js";

let app;
let user;
const browser = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/121.0 Safari/537.36";
const mobile = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15 Safari/604";
vi.mock("passport", () => ({
  default: {
    authenticate: () => (req, _res, next) => {
      req.user = user;
      next();
    },
  },
}));

beforeAll(async () => {
  await setupTestDB();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ENABLE_DEV_LOGIN", "true");
  vi.stubEnv("CLIENT_URL", "http://localhost:5173");
  const { default: authRoutes } = await import("../auth.routes.js");
  app = express();
  app.use(cookieParser());
  app.use(ensureCsrfCookie);
  app.use("/api/auth", authRoutes);
});

beforeEach(async () => {
  user = await User.create({ name: "Thiết bị", email: "devices@example.invalid" });
});
afterEach(clearCollections);
afterAll(async () => {
  vi.unstubAllEnvs();
  await teardownTestDB();
});

const login = (method) => {
  if (method === "dev-login") {
    return request(app).get("/api/auth/dev-login").query({ email: user.email });
  }
  const nonce = generateOAuthNonce();
  const state = createOAuthState({ secret: TEST_JWT_SECRET, clientUrl: "http://localhost:5173", nonce });
  return request(app).get("/api/auth/google/callback")
    .query({ state })
    .set("Cookie", ["googleOAuthState=" + nonce]);
};

const refresh = (token, ua) => withRefreshCsrf(
  request(app).post("/api/auth/refresh").set("User-Agent", ua),
  ["refreshToken=" + token],
);

const readCookie = (response, name) => response.headers["set-cookie"]
  .filter((entry) => entry.startsWith(name + "="))
  .at(-1).split(";", 1)[0].slice(name.length + 1);

const requestCookies = (response, names) =>
  names.map((name) => name + "=" + readCookie(response, name));

describe("ghi nhãn khi tạo phiên", () => {
  it.each(["google", "dev-login"])("%s và refresh cấp CSRF dùng được với chính phiên vừa đặt", async (method) => {
    const checkWrite = async (result) => {
      const token = readCookie(result, "csrfToken");
      expect(result.headers["set-cookie"].filter((value) => value.startsWith("csrfToken=v1.")).length).toBe(1);
      expect(/^v1\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(token)).toBe(true);
      expect(token === result.headers["x-csrf-token"]).toBe(true);
      const cookies = requestCookies(result, ["accessToken", "refreshToken", "csrfToken"]);
      const write = await request(app).delete("/api/auth/sessions")
        .set("Cookie", cookies).set("X-CSRF-Token", token);
      expect(write.status).toBe(200);
    };
    const initial = await login(method).set("User-Agent", browser);
    await checkWrite(initial);
    const next = await request(app).post("/api/auth/refresh")
      .set("Cookie", requestCookies(initial, ["refreshToken", "csrfToken"]))
      .set("X-CSRF-Token", initial.headers["x-csrf-token"]);
    expect(next.status).toBe(200);
    await checkWrite(next);
    expect(next.headers["x-csrf-token"] === initial.headers["x-csrf-token"]).toBe(false);
  });

  it.each(["google", "dev-login"])("%s chỉ lưu nhãn thô, không thay nhãn khi xoay vòng", async (method) => {
    const result = await login(method).set("User-Agent", browser);
    expect(result.status).toBe(302);
    expect(result.headers.location.endsWith("/login-success")).toBe(true);
    const stored = await AuthSession.collection.findOne({ userId: user._id });
    expect(stored.deviceLabel).toBe("Chrome · Windows");
    expect(JSON.stringify(stored).includes(browser)).toBe(false);
    const rotated = await refresh(readCookie(result, "refreshToken"), mobile);
    expect(rotated.status).toBe(200);
    expect((await AuthSession.findById(stored._id)).deviceLabel).toBe("Chrome · Windows");
  });

  it("lấy nhãn từ yêu cầu làm mới khi chuyển phiên cũ", async () => {
    const session = await createAuthSession(user);
    const stored = await AuthSession.findByIdAndDelete(jwt.decode(session.accessToken).sid).select("+tokenDigest");
    await User.updateOne({ _id: user._id }, { $set: {
      refreshToken: stored.tokenDigest,
      refreshSession: {
        familyId: stored.familyId, currentJti: stored.currentJti, expiresAt: stored.absoluteExpiresAt,
      },
    } });
    const result = await refresh(session.refreshToken, mobile);
    expect(result.status).toBe(200);
    const converted = await AuthSession.collection.findOne({ userId: user._id });
    expect(converted.deviceLabel).toBe("Safari · iPhone");
    expect(JSON.stringify(converted).includes(mobile)).toBe(false);
  });
});
