import crypto from "node:crypto";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  csrfBindingFor, csrfProtection, ensureCsrfCookie, issueCsrfToken,
} from "../csrf.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";

const signedFormat = /^v1\.[0-9a-f]{32}\.[0-9a-f]{64}$/;
const family = crypto.randomUUID();
const refreshKey = crypto.randomBytes(32).toString("hex");
const signingKey = crypto.randomBytes(32).toString("hex");
const refreshFor = (familyId, options = {}) => jwt.sign({
  familyId, id: crypto.randomBytes(12).toString("hex"), jti: crypto.randomUUID(),
}, refreshKey, { algorithm: "HS256", expiresIn: "5m", ...options });

const appFor = (global = true) => {
  const app = express();
  app.use(cookieParser());
  if (global) app.use(ensureCsrfCookie);
  app.get("/", (_req, res) => res.sendStatus(200));
  app.post("/", csrfProtection, (_req, res) => res.sendStatus(200));
  return app;
};

const submit = (refresh, cookie, header = cookie, global = true) => {
  const cookies = ["csrfToken=" + cookie];
  if (refresh) cookies.push("refreshToken=" + refresh);
  return request(appFor(global)).post("/").set("Cookie", cookies).set("X-CSRF-Token", header);
};

const issued = (res) => {
  const token = res.headers["x-csrf-token"];
  const cookies = res.headers["set-cookie"] || [];
  expect(signedFormat.test(token)).toBe(true);
  expect(cookies.filter((line) => line.startsWith("csrfToken=")).length).toBe(1);
  expect(cookies.some((line) => line.startsWith("csrfToken=" + token + ";"))).toBe(true);
  return token;
};

const changeFirst = (value) => (value[0] === "a" ? "b" : "a") + value.slice(1);
const legacyCount = () => getMetricsSnapshot().counters["csrf.legacy_token_accepted"];

beforeEach(() => {
  vi.stubEnv("JWT_SECRET", signingKey);
  vi.stubEnv("REFRESH_SECRET", refreshKey);
  resetMetricsForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetMetricsForTests();
});

describe("CSRF ký theo phiên", () => {
  it("tách miền khóa, ký cả family và nonce, không lộ family", () => {
    const refresh = refreshFor(family);
    const token = issueCsrfToken(refresh);
    expect(signedFormat.test(token)).toBe(true);
    expect(token.includes(family)).toBe(false);
    expect(token === issueCsrfToken(refresh)).toBe(false);
    const [, nonce, mac] = token.split(".");
    const key = crypto.createHmac("sha256", signingKey).update("htcoaching.csrf-key.v1").digest();
    const expected = crypto.createHmac("sha256", key)
      .update(["htcoaching.csrf.v1", family, nonce].join("\0")).digest("hex");
    expect(mac === expected).toBe(true);
  });

  it("chỉ lấy family hợp lệ từ chữ ký HS256, kể cả khi hết hạn", () => {
    const expired = refreshFor(family, { expiresIn: -1 });
    expect(csrfBindingFor(expired) === family).toBe(true);
    const wrongKey = jwt.sign({ familyId: family }, signingKey);
    for (const invalid of [
      undefined, "invalid", refreshFor("not-a-family"), refreshFor(undefined), wrongKey,
      refreshFor(family, { algorithm: "HS384" }),
    ]) {
      expect(csrfBindingFor(invalid) === "anon").toBe(true);
    }
  });

  it("giữ cùng ràng buộc sau xoay vòng và với cookie hết hạn", async () => {
    const token = issueCsrfToken(refreshFor(family));
    for (const refresh of [refreshFor(family), refreshFor(family, { expiresIn: -1 })]) {
      const response = await submit(refresh, token);
      expect(response.status).toBe(200);
      expect(response.headers["x-csrf-token"] === token).toBe(true);
      expect(response.headers["set-cookie"] === undefined).toBe(true);
    }
  });

  it.each([true, false])("từ chối sai phiên và cấp lại cho lần thử sau (toàn cục %s)", async (global) => {
    const other = refreshFor(crypto.randomUUID());
    const bound = issueCsrfToken(refreshFor(family));
    for (const wrong of [bound, issueCsrfToken(), "legacy"]) {
      const denied = await submit(other, wrong, wrong, global);
      expect(denied.status).toBe(403);
      expect(denied.body).toEqual({ success: false, code: "CSRF_TOKEN_INVALID", message: "Invalid CSRF token" });
      const replacement = issued(denied);
      expect(replacement === wrong).toBe(false);
      expect((await submit(other, replacement)).status).toBe(200);
    }
    expect(legacyCount()).toBe(0);
    expect((await submit(null, bound)).status).toBe(403);
  });

  it("chỉ đếm token cũ khớp nhau khi ẩn danh, cấp lại dạng ký", async () => {
    const allowed = await submit(null, "legacy");
    expect(allowed.status).toBe(200);
    const signed = issued(allowed);
    expect((await submit(null, signed)).status).toBe(200);
    expect((await submit(null, "legacy", "different")).status).toBe(403);
    expect((await submit(refreshFor(family, { expiresIn: -1 }), "legacy")).status).toBe(403);
    expect(legacyCount()).toBe(1);
  });

  it("kiểm tra độ dài, nonce, mac và cặp cookie/header kể cả khi ẩn danh", async () => {
    for (const refresh of [null, refreshFor(family)]) {
      const token = issueCsrfToken(refresh);
      const [, nonce, mac] = token.split(".");
      for (const bad of [
        "v1.", "v1.a.b", token.slice(0, -1), token + "a",
        "v1." + changeFirst(nonce) + "." + mac,
        "v1." + nonce + "." + changeFirst(mac),
        "v1." + "z".repeat(32) + "." + mac,
      ]) {
        const res = await submit(refresh, bad);
        expect(res.status).toBe(403);
        expect(res.body.code).toBe("CSRF_TOKEN_INVALID");
      }
      expect((await submit(refresh, token, issueCsrfToken(refresh))).status).toBe(403);
    }
  });

  it("GET tự cấp khi thiếu hoặc đổi phiên, giữ token hợp lệ", async () => {
    const app = appFor();
    const anon = issued(await request(app).get("/"));
    const refresh = refreshFor(family);
    const cookie = "refreshToken=" + refresh;
    for (const stale of [anon, "legacy", issueCsrfToken(refreshFor(crypto.randomUUID()))]) {
      const next = issued(await request(app).get("/").set("Cookie", [cookie, "csrfToken=" + stale]));
      const ok = await request(app).get("/").set("Cookie", [cookie, "csrfToken=" + next]);
      expect(ok.headers["x-csrf-token"] === next).toBe(true);
      expect(ok.headers["set-cookie"] === undefined).toBe(true);
      expect((await submit(refresh, next)).status).toBe(200);
    }
  });

  it("từ chối cookie mà bộ phân tích chuyển thành đối tượng", async () => {
    const encoded = encodeURIComponent('j:{"a":1}');
    const denied = await submit(null, encoded, encoded);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("CSRF_TOKEN_INVALID");
    issued(denied);
  });
});
