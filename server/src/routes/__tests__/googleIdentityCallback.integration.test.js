import { randomUUID } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import passport from "passport";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { clearCollections, setupTestDB, teardownTestDB, TEST_JWT_SECRET } from "../../__tests__/setup.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import AuthSession from "../../models/AuthSession.js";
import User from "../../models/User.js";
import { verifyGoogleLogin } from "../../services/googleLogin.service.js";
import { createOAuthState, generateOAuthNonce } from "../../utils/oauthState.js";
import { safeLog } from "../../utils/safeLogger.js";
import authRoutes from "../auth.routes.js";

const clientUrl = "http://localhost:5173";
const app = express();
app.use(cookieParser());
app.use(passport.initialize());
app.use("/api/auth", authRoutes);
const callback = () => {
  const nonce = generateOAuthNonce();
  const state = createOAuthState({ secret: TEST_JWT_SECRET, clientUrl, nonce });
  return request(app).get("/api/auth/google/callback").query({ state }).set("Cookie", "googleOAuthState=" + nonce);
};

beforeAll(async () => {
  await setupTestDB();
  vi.stubEnv("CLIENT_URL", clientUrl);
  await AuthIdentity.init();
});
afterEach(async () => {
  passport.unuse("google");
  vi.restoreAllMocks();
  await clearCollections();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await teardownTestDB();
});

describe("callback Google qua Passport", () => {
  it("hiển thị xung đột tài khoản bằng tiếng Việt mà không tạo phiên mới", async () => {
    vi.spyOn(safeLog, "security").mockImplementation(() => {});
    const email = randomUUID() + "@gmail.com";
    const user = await User.create({ email, name: "Học viên" });
    const id = randomUUID();
    await AuthIdentity.create({ provider: "google", subject: id, userId: user.id });
    const profile = { id: randomUUID(), emails: [{ value: email, verified: true }] };
    passport.use("google", {
      authenticate() {
        verifyGoogleLogin(null, null, profile, (error, account, info) => {
          if (error) return this.error(error);
          if (!account) return this.fail(info);
          return this.success(account);
        });
      },
    });
    const conflict = await callback();
    expect(conflict.status).toBe(409);
    expect(conflict.body).toEqual({
      success: false, code: "IDENTITY_ALREADY_LINKED",
      message: "Tài khoản này đã liên kết với một tài khoản Google khác. Vui lòng liên hệ hỗ trợ.",
    });
    expect(await AuthSession.countDocuments()).toBe(0);
    profile.id = id;
    const success = await callback();
    expect(success.status).toBe(302);
    expect(success.headers.location).toBe(clientUrl + "/login-success");
    expect(await AuthSession.countDocuments({ userId: user.id, clientType: "web" })).toBe(1);
  });

  it("không đưa phản hồi gốc từ nhà cung cấp ra HTTP", async () => {
    const detail = randomUUID();
    passport.use("google", { authenticate() { this.fail({ message: detail }); } });
    const denied = await callback();
    expect(denied.status).toBe(401);
    expect(denied.body).toMatchObject({ success: false, code: "IDENTITY_INVALID" });
    expect(denied.text.includes(detail)).toBe(false);
  });
});
