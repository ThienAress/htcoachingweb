import cors from "cors";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { buildCorsConfig } from "../cors.js";

const appOrigin = "https://app.example.com";
const previewOrigin = "https://preview.example.com";
const fallbackOrigins = ["https://htcoachingweb.netlify.app", "http://localhost:5173"];
const allowedHeaders = [
  "Content-Type",
  "Authorization",
  "X-CSRF-Token",
  "X-Request-Id",
  "Traceparent",
];
const exposedHeaders = [
  "X-CSRF-Token",
  "X-Request-Id",
  "X-Trace-Id",
  "X-AI-Conversation-Id",
];
const methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"];

function corsRequests(corsOptions, origin) {
  const app = express();
  app.use(cors(corsOptions));
  app.get("/", (_req, res) => res.json({ success: true }));
  app.use((error, _req, res, _next) => {
    res.status(error.status).json({ success: false, code: error.code });
  });

  const get = request(app).get("/");
  const preflight = request(app)
    .options("/")
    .set("Access-Control-Request-Method", "POST")
    .set("Access-Control-Request-Headers", "Content-Type,X-CSRF-Token");
  if (origin !== undefined) {
    get.set("Origin", origin);
    preflight.set("Origin", origin);
  }
  return Promise.all([get, preflight]);
}

async function expectAllowed(corsOptions, origin) {
  const callback = vi.fn();
  corsOptions.origin(origin, callback);
  expect(callback).toHaveBeenCalledExactlyOnceWith(null, true);

  const [get, preflight] = await corsRequests(corsOptions, origin);
  expect(get.status).toBe(200);
  expect(get.body).toEqual({ success: true });
  expect(preflight.status).toBe(204);
  for (const { headers } of [get, preflight]) {
    expect(headers["access-control-allow-origin"]).toBe(origin);
    expect(headers["access-control-allow-credentials"]).toBe("true");
    expect(headers["access-control-expose-headers"]).toBe(exposedHeaders.join(","));
  }
  expect(preflight.headers["access-control-allow-headers"]).toBe(allowedHeaders.join(","));
  expect(preflight.headers["access-control-allow-methods"]).toBe(methods.join(","));
}

async function expectDenied(corsOptions, origin) {
  const callback = vi.fn();
  corsOptions.origin(origin, callback);
  expect(callback).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  expect(callback.mock.calls[0][0]).toMatchObject({
    message: "Origin denied by CORS policy",
    status: 403,
    code: "CORS_ORIGIN_DENIED",
  });

  const responses = await corsRequests(corsOptions, origin);
  for (const { status, body, headers } of responses) {
    expect(status).toBe(403);
    expect(body.code).toBe("CORS_ORIGIN_DENIED");
    expect(headers).not.toHaveProperty("access-control-allow-origin");
    expect(headers).not.toHaveProperty("access-control-allow-credentials");
  }
}

describe("buildCorsConfig", () => {
  it("keeps the allowlist for createSecurityHeaders separate from preview origins", async () => {
    const { corsOptions, allowedOrigins, previewOrigins } = buildCorsConfig({
      env: {
        ALLOWED_ORIGINS: " https://a.example , ,https://b.example ",
        PREVIEW_ORIGINS: " https://preview.example.com , , https://preview2.example.com,",
      },
      isProduction: true,
    });
    expect(allowedOrigins).toEqual(["https://a.example", "https://b.example"]);
    expect(previewOrigins).toEqual([previewOrigin, "https://preview2.example.com"]);
    expect(corsOptions).toMatchObject({ credentials: true, allowedHeaders, exposedHeaders, methods });
    for (const origin of [...allowedOrigins, ...previewOrigins]) {
      await expectAllowed(corsOptions, origin);
    }
    await expectDenied(corsOptions, "https://preview.example.com.evil.test");
  });

  it("reflects the exact configured origin and excludes development defaults", async () => {
    const { corsOptions } = buildCorsConfig({
      env: { ALLOWED_ORIGINS: appOrigin },
      isProduction: false,
    });
    await expectAllowed(corsOptions, appOrigin);
    await expectDenied(corsOptions, "http://localhost:5173");
  });

  it("accepts requests without Origin even with an empty production allowlist", async () => {
    // Chủ đích cho phép app di động và server-to-server gửi request không có Origin.
    // Với request dùng cookie, CSRF (PR #380) đảm nhiệm việc bảo vệ này, không phải CORS.
    const { corsOptions } = buildCorsConfig({ env: {}, isProduction: true });
    await expectAllowed(corsOptions, undefined);
  });

  it.each([
    "https://evil.app.example.com",
    "https://app.example.com.evil.test",
    "https://evilapp.example.com",
    "http://app.example.com",
    "https://app.example.com:8443",
    "https://app.example.com/",
    "https://APP.example.com",
    "null",
    "*",
  ])("rejects the non-matching Origin %s", async (origin) => {
    const { corsOptions } = buildCorsConfig({
      env: { ALLOWED_ORIGINS: appOrigin },
      isProduction: true,
    });
    await expectDenied(corsOptions, origin);
  });

  it("treats an asterisk in ALLOWED_ORIGINS as a literal entry", async () => {
    const { corsOptions, allowedOrigins } = buildCorsConfig({
      env: { ALLOWED_ORIGINS: "*" },
      isProduction: false,
    });
    expect(allowedOrigins).toEqual(["*"]);
    await expectDenied(corsOptions, appOrigin);
    await expectDenied(corsOptions, "https://another.example");
    await expectAllowed(corsOptions, undefined);
  });

  it("has no fallback origins in production", async () => {
    const { corsOptions, allowedOrigins, previewOrigins } = buildCorsConfig({
      env: {},
      isProduction: true,
    });
    expect(allowedOrigins).toEqual([]);
    expect(previewOrigins).toEqual([]);
    for (const origin of fallbackOrigins) {
      await expectDenied(corsOptions, origin);
    }
  });

  it("uses only the two fallback origins outside production when unconfigured", async () => {
    const { corsOptions, allowedOrigins } = buildCorsConfig({ env: {}, isProduction: false });
    expect(allowedOrigins).toEqual(fallbackOrigins);
    for (const origin of fallbackOrigins) {
      await expectAllowed(corsOptions, origin);
    }
    await expectDenied(corsOptions, appOrigin);
  });

  it("filters blank entries in an explicit list without enabling fallbacks", async () => {
    const { corsOptions, allowedOrigins } = buildCorsConfig({
      env: { ALLOWED_ORIGINS: " , , " },
      isProduction: false,
    });
    expect(allowedOrigins).toEqual([]);
    await expectDenied(corsOptions, "http://localhost:5173");
  });
});
