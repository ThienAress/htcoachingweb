import { createHash, randomBytes, randomUUID } from "node:crypto";
import { authResponse } from "@htcoaching/contracts";
import cookieParser from "cookie-parser";
import express from "express";
import passport from "passport";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCollections, setupTestDB, teardownTestDB, TEST_JWT_SECRET } from "../../../__tests__/setup.js";
import { isAppBrowserLoginEnabled, readBrowserLogin } from "../../../config/appBrowserLogin.js";
import AuthSession from "../../../models/AuthSession.js";
import User from "../../../models/User.js";
import { issueBrowserCode, redeemBrowserCode } from "../../../services/appBrowserLogin.service.js";
import { createOAuthState, verifyOAuthState } from "../../../utils/oauthState.js";
import { safeLog } from "../../../utils/safeLogger.js";
import authRoutes from "../../auth.routes.js";
import { createV1Router, v1ErrorHandler, v1NotFound } from "../index.js";

const redirect = "exp://192.168.1.2:8081/--/";
const clientUrl = "http://localhost:5173";
const pair = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

let app;
let user;
let googleRequest;
let outcome;
const start = query => request(app).get("/api/auth/google/app").query(query);
const exchange = body => request(app).post("/api/v1/auth/browser").send({ clientType: "ios", ...body });
const callback = ({ state, cookie }) =>
  request(app).get("/api/auth/google/callback").query({ state, code: "google" }).set("Cookie", cookie);
const begin = async (challenge) => {
  const response = await start({ challenge, redirect });
  expect(response.status).toBe(302);
  return { state: googleRequest.state, cookie: response.headers["set-cookie"][0].split(";")[0] };
};
const codeIn = html => html.match(/login_code=([A-Za-z0-9_-]{43})"/)?.[1];

beforeAll(async () => {
  await setupTestDB();
  await Promise.all([AuthSession.init(), User.init()]);
});
beforeEach(async () => {
  vi.stubEnv("CLIENT_URL", clientUrl);
  vi.stubEnv("APP_ENV", "staging");
  vi.stubEnv("APP_BROWSER_LOGIN_ENABLED", "true");
  for (const level of ["info", "security", "error"]) vi.spyOn(safeLog, level).mockImplementation(() => {});
  user = await User.create({ email: randomUUID() + "@gmail.com", name: "Học viên" });
  googleRequest = undefined;
  outcome = strategy => strategy.success(user);
  passport.use("google", {
    authenticate(req, options) {
      if (req.path === "/google/callback") return outcome(this);
      googleRequest = options;
      return this.redirect("https://accounts.google.com/o/oauth2/v2/auth");
    },
  });
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(passport.initialize());
  app.use("/api/v1", createV1Router(), v1NotFound, v1ErrorHandler);
  app.use("/api/auth", authRoutes);
});
afterEach(async () => {
  passport.unuse("google");
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("đăng nhập app qua trình duyệt", () => {
  it("chỉ mở ở staging khi bật cờ", async () => {
    const { verifier, challenge } = pair();
    for (const [environment, flag] of [["production", "true"], ["", "true"], ["development", "true"], ["staging", "false"], ["staging", ""]]) {
      vi.stubEnv("APP_ENV", environment);
      vi.stubEnv("APP_BROWSER_LOGIN_ENABLED", flag);
      expect(isAppBrowserLoginEnabled()).toBe(false);
      const opened = await start({ challenge, redirect });
      expect([opened.status, opened.body.code, opened.headers["set-cookie"]]).toEqual([404, "NOT_FOUND", undefined]);
      const code = issueBrowserCode(user.id, challenge);
      expect((await exchange({ code, codeVerifier: verifier })).status).toBe(404);
      expect(redeemBrowserCode(code, verifier)).toBe(user.id);
    }
    expect(await AuthSession.countDocuments()).toBe(0);
  });

  it("chỉ quay về Expo Go trong mạng nội bộ với chuỗi thử thách đúng dạng", async () => {
    const { challenge } = pair();
    for (const host of ["10.0.0.5", "172.16.0.9", "172.31.255.1", "192.168.100.20"]) {
      const target = "exp://" + host + ":8081/--/";
      expect(readBrowserLogin({ challenge, redirect: target })).toEqual({ challenge, redirect: target });
    }
    for (const target of [
      "https://evil.example/--/", "exp://evil.example:8081/--/", "exp://8.8.8.8:8081/--/", "exp://172.32.0.1:8081/--/",
      "exp://192.168.1.2:8081@evil.example/--/", "exp://192.168.1.2.evil.example:8081/--/", "exp://192.168.1.2:8081/--/?a=1",
      'exp://192.168.1.2:8081/--/"><script>', "exp://192.168.1.2:8081/--/\n", "javascript:alert(1)", undefined, [redirect],
    ]) {
      expect(readBrowserLogin({ challenge, redirect: target })).toBeNull();
    }
    for (const wrong of [undefined, "", challenge + "a", challenge.slice(1), "=".repeat(43), [challenge]]) {
      expect(readBrowserLogin({ challenge: wrong, redirect })).toBeNull();
    }
    expect((await start({ challenge, redirect: "https://evil.example/" })).status).toBe(404);
  });

  it("đổi mã một lần lấy phiên app, trình duyệt không có phiên web", async () => {
    const { verifier, challenge } = pair();
    const login = await begin(challenge);
    const page = await callback(login);
    expect(page.status).toBe(200);
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(page.headers["referrer-policy"]).toBe("no-referrer");
    expect(page.headers["set-cookie"].every(cookie => cookie.startsWith("googleOAuthState=;"))).toBe(true);
    expect(await AuthSession.countDocuments()).toBe(0);
    const code = codeIn(page.text);
    expect(page.text).toContain(`href="${redirect}?login_code=${code}"`);
    expect(page.text).toContain("Mở lại app HT Coaching");

    const session = await exchange({ code, codeVerifier: verifier, deviceLabel: "iPhone" });
    expect(session.status).toBe(200);
    expect(authResponse.safeParse(session.body).success).toBe(true);
    expect(session.body.data.user.id).toBe(user.id);
    expect(session.headers["set-cookie"]).toBeUndefined();
    expect(await AuthSession.countDocuments({ userId: user.id, clientType: "ios" })).toBe(1);

    const again = await exchange({ code, codeVerifier: verifier });
    expect([again.status, again.body.code, again.body.message])
      .toEqual([401, "LOGIN_CODE_INVALID", "Lượt đăng nhập đã hết hạn. Vui lòng đăng nhập lại."]);
    expect(await AuthSession.countDocuments()).toBe(1);
    const logged = JSON.stringify([safeLog.info.mock.calls, safeLog.security.mock.calls, safeLog.error.mock.calls]);
    expect(logged.includes(code) || logged.includes(verifier)).toBe(false);
  });

  it("chuỗi đối chiếu sai huỷ luôn mã, mã hết hạn sau 60 giây", async () => {
    const { verifier, challenge } = pair();
    const code = issueBrowserCode(user.id, challenge);
    expect((await exchange({ code, codeVerifier: pair().verifier })).body.code).toBe("LOGIN_CODE_INVALID");
    expect((await exchange({ code, codeVerifier: verifier })).body.code).toBe("LOGIN_CODE_INVALID");

    const now = Date.now();
    expect(redeemBrowserCode(issueBrowserCode(user.id, challenge, now), verifier, now + 59_999)).toBe(user.id);
    const late = issueBrowserCode(user.id, challenge, now);
    expect(() => redeemBrowserCode(late, verifier, now + 60_000)).toThrow("Lượt đăng nhập đã hết hạn");
    for (const wrong of [{ code }, { codeVerifier: verifier }, { code: "x", codeVerifier: verifier }, { code: { $ne: 1 }, codeVerifier: verifier }]) {
      expect((await exchange(wrong)).status).toBe(400);
    }
    expect(await AuthSession.countDocuments()).toBe(0);
  });

  it("số mã chờ có giới hạn, mã cũ nhất bị bỏ trước", () => {
    const { verifier, challenge } = pair();
    const first = issueBrowserCode(user.id, challenge);
    const rest = Array.from({ length: 200 }, () => issueBrowserCode(user.id, challenge));
    expect(() => redeemBrowserCode(first, verifier)).toThrow();
    expect(rest.map(code => redeemBrowserCode(code, verifier))).toEqual(rest.map(() => user.id));
  });

  it("từ chối ở Google hoặc lỗi đăng nhập thì quay lại app mà không có mã", async () => {
    const detail = randomUUID();
    for (const fail of [strategy => strategy.fail({ message: detail }), strategy => strategy.error(new Error(detail))]) {
      outcome = fail;
      const page = await callback(await begin(pair().challenge));
      expect(page.status).toBe(401);
      expect(page.text).toContain("Chưa đăng nhập được");
      expect(page.text).toContain(`href="${redirect}"`);
      expect(page.text.includes(detail) || page.text.includes("login_code")).toBe(false);
    }
    expect(safeLog.error).toHaveBeenCalledTimes(1);
    expect(await AuthSession.countDocuments()).toBe(0);
  });

  it("thiếu cookie của trình duyệt đã mở thì không cấp mã", async () => {
    const { state } = await begin(pair().challenge);
    for (const cookie of ["a=b", "googleOAuthState=" + randomUUID()]) {
      const denied = await callback({ state, cookie });
      expect(denied.headers.location).toBe(clientUrl + "/login?error=invalid_oauth_state");
    }
  });

  it("tắt cờ giữa chừng thì không cấp mã", async () => {
    const login = await begin(pair().challenge);
    vi.stubEnv("APP_BROWSER_LOGIN_ENABLED", "false");
    const page = await callback(login);
    expect(page.status).toBe(401);
    expect(page.text).not.toContain("login_code");
  });

  it("đăng nhập web giữ nguyên, tham số của app không lẫn vào", async () => {
    const nonce = randomUUID();
    const opened = await request(app).get("/api/auth/google").query({ client_url: clientUrl, challenge: pair().challenge, redirect });
    expect(opened.status).toBe(302);
    const cookie = opened.headers["set-cookie"][0].split(";")[0];
    const payload = verifyOAuthState({ state: googleRequest.state, secret: TEST_JWT_SECRET, expectedNonce: cookie.split("=")[1] });
    expect(Object.keys(payload).sort()).toEqual(["clientUrl", "iat", "nonce"]);
    const response = await callback({
      state: createOAuthState({ secret: TEST_JWT_SECRET, clientUrl, nonce }), cookie: "googleOAuthState=" + nonce,
    });
    expect(response.headers.location).toBe(clientUrl + "/login-success");
    expect(await AuthSession.countDocuments({ userId: user.id, clientType: "web" })).toBe(1);
  });
});
