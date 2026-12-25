import { randomBytes } from "node:crypto";
import express from "express";
import multer from "multer";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as sepayConfig from "../../config/sepay.js";
import { receiveSePayWebhook } from "../../controllers/sepayWebhook.controller.js";
import { protect } from "../../middlewares/auth.middleware.js";
import { protectCookieOrBearer } from "../../middlewares/bearerAuth.js";
import { coachingFeedbackUploadLimiter, uploadCoachingVideo } from "../../middlewares/coachingUpload.js";
import { csrfProtection } from "../../middlewares/csrf.js";
import { uploadExerciseInstructionsJson } from "../../middlewares/exerciseInstructionsJsonUpload.js";
import { optionalAuth } from "../../middlewares/optionalAuth.js";
import { cspReportLimiter, rumLimiter, sepayWebhookLimiter } from "../../middlewares/rateLimit.js";
import { resetMetricsForTests } from "../../observability/metrics.js";
import * as sepayProvider from "../../services/sepayBankTransaction.provider.js";
import f1AiRuleRoutes from "../f1AiRule.routes.js";
import opsRoutes from "../ops.routes.js";
import sepayWebhookRoutes from "../sepayWebhook.routes.js";
import siteSettingRoutes from "../siteSetting.routes.js";
import { scanServerEntry } from "./apiNamingScan.js";
import { v1Router } from "../v1/index.js";
import { fixtureTotals, isMultipartStep, repositoryTotals, uploadExportCount } from "./csrfCoverageScan.js";

// recipeUpload gọi config() lúc import. Bộ test chỉ dùng cấu hình từ globalSetup.
vi.mock("dotenv", () => ({ default: { config: () => ({}) } }));

const exceptions = [
  {
    method: "POST",
    path: "/api/ops/web-vitals",
    reason: "Số liệu hiệu năng ẩn danh, không dùng phiên cookie.",
    limiter: rumLimiter,
  },
  {
    method: "POST",
    path: "/api/ops/csp-report",
    reason: "Báo cáo CSP ẩn danh, không dùng phiên cookie.",
    limiter: cspReportLimiter,
    parser: express.json().name,
  },
  {
    method: "POST",
    path: "/api/webhooks/sepay",
    reason: "SePay xác thực chữ ký HMAC trên nội dung gốc của webhook.",
    limiter: sepayWebhookLimiter,
    parser: express.raw().name,
  },
];

const { mounts, guards } = scanServerEntry();

afterEach(() => {
  vi.restoreAllMocks();
  resetMetricsForTests();
});

describe("Explicit CSRF exceptions", () => {
  it("keeps exactly three distinct exceptions with a reason", () => {
    const keys = exceptions.map(({ method, path }) => [method, path].join(" "));
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { reason } of exceptions) expect(reason.trim()).not.toBe("");
  });

  it.each(exceptions)("$method $path keeps its session-independent chain", (entry) => {
    const webhook = entry.path === "/api/webhooks/sepay";
    const prefix = webhook ? "/api/webhooks/sepay" : "/api/ops";
    const file = webhook ? "sepayWebhook.routes.js" : "ops.routes.js";
    const router = webhook ? sepayWebhookRoutes : opsRoutes;
    const label = [entry.method, entry.path, file].join(" ");
    expect(mounts, label).toContainEqual({ prefix, file });
    const path = entry.path.slice(prefix.length) || "/";
    const matches = router.stack.filter(({ route }) =>
      route?.path === path && route.methods[entry.method.toLowerCase()],
    );
    expect(matches, label).toHaveLength(1);

    const chain = matches[0].route.stack.map(({ handle }) => handle);
    const preceding = router.stack.slice(0, router.stack.indexOf(matches[0]));
    expect(preceding.filter(layer => !layer.route), label).toHaveLength(0);
    const prefixGuards = guards.filter(guard =>
      entry.path === guard.prefix || entry.path.startsWith(guard.prefix + "/"),
    );
    for (const guard of prefixGuards) {
      expect(guard.guard, label).not.toMatch(/^(protect|optionalAuth|requireSession)$/);
    }
    expect(chain, label).not.toContain(protect);
    expect(chain, label).not.toContain(optionalAuth);
    expect(chain, label).toHaveLength(entry.parser ? 3 : 2);
    expect(chain[0], label).toBe(entry.limiter);
    if (entry.parser) expect(chain[1].name, label).toBe(entry.parser);
    if (webhook) expect(chain.at(-1), label).toBe(receiveSePayWebhook);
  });

  it("POST /api/webhooks/sepay verifies the signature on raw bytes before normalization", async () => {
    vi.spyOn(sepayConfig, "requireSePayWebhookConfig").mockReturnValue({
      webhookSecret: randomBytes(32).toString("hex"),
    });
    const verify = vi.spyOn(sepayProvider, "verifySePayWebhookSignature");
    const normalize = vi.spyOn(sepayProvider, "normalizeSePayWebhook");
    const app = express();
    app.use("/api/webhooks/sepay", sepayWebhookRoutes);
    const body = '{ "test": true }';

    const response = await request(app)
      .post("/api/webhooks/sepay")
      .type("json")
      .set("x-sepay-timestamp", String(Math.floor(Date.now() / 1000)))
      .send(body);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_SIGNATURE");
    expect(verify).toHaveBeenCalledOnce();
    expect(verify.mock.calls[0][0].rawBody).toEqual(Buffer.from(body));
    expect(normalize).not.toHaveBeenCalled();
  });
});

describe("CSRF middleware order on the documented routers", () => {
  it.each([
    ["POST", "/"],
    ["PUT", "/:id"],
    ["DELETE", "/:id"],
  ])("%s /api/f1-ai-rules%s starts the write chain with csrfProtection", (method, path) => {
    expect(mounts).toContainEqual({ prefix: "/api/f1-ai-rules", file: "f1AiRule.routes.js" });
    const layer = f1AiRuleRoutes.stack.find(({ route }) => route?.path === path);
    const first = layer.route.stack.find(step => step.method === method.toLowerCase());
    expect(first?.handle, "f1AiRule.routes.js").toBe(csrfProtection);
  });

  it("siteSetting.routes.js applies router CSRF before the multipart image uploads", () => {
    expect(mounts).toContainEqual({ prefix: "/api/site-settings", file: "siteSetting.routes.js" });
    const { stack } = siteSettingRoutes;
    const csrf = stack.findIndex(layer => !layer.route && layer.handle === csrfProtection);
    expect(csrf).toBeGreaterThanOrEqual(0);
    const upload = multer().single("image").name;
    const sections = ["hero", "hero-avatars", "about", "trainer", "classes", "tools"];
    for (const section of sections) {
      for (const suffix of ["", "/:itemKey"]) {
        const path = "/upload/" + section + suffix;
        const label = "POST /api/site-settings" + path + " (siteSetting.routes.js)";
        const index = stack.findIndex(({ route }) => route?.path === path && route.methods.post);
        expect(index, label).toBeGreaterThan(csrf);
        expect(stack[index].route.stack[0].handle.name, label).toBe(upload);
      }
    }
  });
});

describe("CSRF policy fixtures", () => {
  const finish = (_req, res) => res.sendStatus(204);
  const upload = multer().single("image");

  it.each([
    ["POST /items", router => router.post("/items", finish), "POST /fixture/items"],
    ["PATCH /items/:id", router => router.route("/items/:id").get(csrfProtection, finish).patch(finish),
      "PATCH /fixture/items/:id"],
    ["POST /images with late CSRF", router => router.post("/images", upload, csrfProtection, finish),
      "POST /fixture/images", "multipart before CSRF"],
    ["POST /import with wrapped upload before CSRF",
      router => router.post("/import", uploadExerciseInstructionsJson, csrfProtection, finish),
      "POST /fixture/import", "multipart before CSRF"],
    ["POST /items before router.use", router => {
      router.post("/items", finish);
      router.use(csrfProtection);
    }, "POST /fixture/items"],
    ["POST /items outside the protected prefix", router => {
      router.use("/other", csrfProtection);
      router.post("/items", finish);
    }, "POST /fixture/items"],
  ])("rejects %s", async (_label, build, route, reason = "expected CSRF") => {
    expect(await fixtureTotals(build)).toEqual({
      writes: 1, protected: 0, exceptions: 0,
      samples: [route + " (fixture.routes.js): " + reason],
    });
  });

  it("distinguishes exported upload functions from limiters, Multer instances and namesakes", () => {
    expect(isMultipartStep(uploadExerciseInstructionsJson)).toBe(true);
    expect(isMultipartStep(coachingFeedbackUploadLimiter)).toBe(false);
    expect(isMultipartStep(uploadCoachingVideo)).toBe(false);
    expect(isMultipartStep(function uploadExerciseInstructionsJson() {})).toBe(false);
  });

  it("accepts a wrapped upload after CSRF", async () => {
    const counts = await fixtureTotals(router => {
      router.post("/import", csrfProtection, uploadExerciseInstructionsJson, finish);
    });
    expect(counts).toEqual({ writes: 1, protected: 1, exceptions: 0, samples: [] });
  });

  it("accepts per-method and preceding router middleware in declaration order", async () => {
    const counts = await fixtureTotals(router => {
      router.get("/items", finish);
      router.route("/items").post(csrfProtection, upload, finish).patch(csrfProtection, finish);
      router.use(csrfProtection);
      router.put("/items/:id", upload, finish);
      router.delete("/items/:id", finish);
    });
    expect(counts).toEqual({ writes: 4, protected: 4, exceptions: 0, samples: [] });
  });

  it("applies a mount guard to a child router", async () => {
    const counts = await fixtureTotals(router => {
      const child = express.Router();
      child.post("/images", upload, finish);
      router.use("/items", child);
    }, { mount: [csrfProtection] });
    expect(counts).toEqual({ writes: 1, protected: 1, exceptions: 0, samples: [] });
  });

  it("matches a parent prefix against the entire nested path, including the child's route", async () => {
    const counts = await fixtureTotals(router => {
      const child = express.Router();
      child.post("/images", upload, finish);
      child.post("/items", finish);
      router.use("/catalog/images", csrfProtection);
      router.use("/catalog", child);
    });
    expect(counts).toEqual({
      writes: 2, protected: 1, exceptions: 0,
      samples: ["POST /fixture/catalog/items (fixture.routes.js): expected CSRF"],
    });
  });

  it("keeps each child guard scoped and resolves nested paths", async () => {
    const counts = await fixtureTotals(router => {
      const parent = express.Router();
      const child = express.Router();
      child.use(csrfProtection);
      child.post("/", upload, finish);
      parent.use("/images", child);
      parent.post("/event", finish);
      router.use("/items", parent);
      router.post("/images", finish);
    }, { exceptions: [{ method: "POST", path: "/fixture/items/event" }] });
    expect(counts).toEqual({
      writes: 3, protected: 1, exceptions: 1,
      samples: ["POST /fixture/images (fixture.routes.js): expected CSRF"],
    });
  });

  it("rejects duplicate or unused exceptions", async () => {
    const entry = { method: "POST", path: "/fixture/event" };
    const build = router => router.post("/event", finish);
    await expect(fixtureTotals(build, { exceptions: [entry, entry] })).rejects.toThrow("Duplicate");
    await expect(fixtureTotals(build, {
      exceptions: [{ ...entry, method: "PUT" }],
    })).rejects.toThrow("Unused");
  });
});

describe("ADR 0005 Phase 0A", () => {
  it("xác thực lại trên app chỉ nhận Bearer", () => {
    const reauth = v1Router.stack.find(({ v1Policy }) => v1Policy.path === "/auth/reauthentications");
    expect(reauth.v1Policy).toMatchObject({ method: "post", auth: "bearer" });
  });

  it("mục xem khách chỉ có thao tác đọc Bearer, lịch dạy ghi được nhưng chỉ nhận Bearer", () => {
    const policies = v1Router.stack.map(layer => layer.v1Policy);
    const reads = policies.filter(policy => policy.path.startsWith("/coach-clients"));
    expect(reads).toHaveLength(6);
    for (const route of reads) expect(route).toMatchObject({ method: "get", auth: "bearer" });
    const schedules = policies.filter(policy => policy.path.startsWith("/coach-schedules"));
    expect(schedules.map(route => route.method).sort()).toEqual(["delete", "get", "get", "post", "put"]);
    for (const route of schedules) expect(route.auth).toBe("bearer");
  });

  it("kiểm chính sách mọi thao tác ghi v1 của khách và bắt buộc CSRF khi xoá qua cookie", async () => {
    const app = express();
    app.use((req, _res, next) => { req.cookies = {}; next(); });
    const writes = v1Router.stack.filter(({ v1Policy }) =>
      v1Policy.method !== "get" && !v1Policy.path.startsWith("/auth/"));
    expect(writes.map(({ v1Policy: p }) => [p.method, p.path, p.auth]).sort()).toEqual([
      ["delete", "/ai-conversations", "bearer"],
      ["delete", "/ai-conversations/:id", "bearer"],
      ["delete", "/ai-memories/me", "bearer"],
      ["delete", "/ai-memories/me/:kind", "bearer"],
      ["delete", "/check-ins/:id", "bearer"],
      ["delete", "/coach-online-workouts/:clientId/:dateKey", "bearer"],
      ["delete", "/coach-schedules/:id", "bearer"],
      ["delete", "/coach-workout-plans/:id", "bearer"],
      ["delete", "/coaching-comments/:commentId", "bearer"],
      ["delete", "/exercises/:exerciseId/reviews/me", "bearer"],
      ["delete", "/f1-customers/:id", "bearer"],
      ["delete", "/f1-customers/:id/phase-reviews/:stage", "bearer"],
      ["delete", "/f1-customers/:id/photos/:view", "bearer"],
      ["delete", "/me", "cookie|bearer"],
      ["delete", "/meal-plan-preferences/me", "bearer"],
      ["delete", "/online-workouts/:dateKey/exercises/:exerciseId/video", "bearer"],
      ["delete", "/push-devices/current", "bearer"],
      ["delete", "/recipe-bookmarks/:id", "bearer"],
      ["delete", "/recipes/:recipeId/reviews/me", "bearer"],
      ["delete", "/training-bookings/:id", "bearer"],
      ["patch", "/coaching-comments/:commentId", "bearer"],
      ["patch", "/f1-customers/:id/intake", "bearer"],
      ["patch", "/me/profile", "bearer"],
      ["patch", "/saved-meal-plans/:id", "bearer"],
      ["post", "/ai-conversations/:id/feedback", "bearer"],
      ["post", "/ai-conversations/:id/reports", "bearer"],
      ["post", "/ai-messages", "bearer"],
      ["post", "/check-ins", "bearer"],
      ["post", "/coach-body-assessments/:clientId/:weekStartDateKey/publish", "bearer"],
      ["post", "/coach-contracts", "bearer"],
      ["post", "/coach-contracts/:id/cancel", "bearer"],
      ["post", "/coach-contracts/:id/send", "bearer"],
      ["post", "/coach-demo-videos", "bearer"],
      ["post", "/coach-habits", "bearer"],
      ["post", "/coach-habits/:id/archive", "bearer"],
      ["post", "/coach-meals/:journalId/comments", "bearer"],
      ["post", "/coach-meals/:journalId/read", "bearer"],
      ["post", "/coach-online-workouts/:clientId/:dateKey/comments", "bearer"],
      ["post", "/coach-packages", "bearer"],
      ["post", "/coach-schedules", "bearer"],
      ["post", "/coach-workout-plans", "bearer"],
      ["post", "/coach-workout-plans/:id/comments", "bearer"],
      ["post", "/coach-workout-plans/:id/duplicate", "bearer"],
      ["post", "/coaching-comments", "bearer"],
      ["post", "/coaching-habits", "bearer"],
      ["post", "/coaching-habits/:id/status", "bearer"],
      ["post", "/daily-journals/:dateKey/corrections", "bearer"],
      ["post", "/daily-journals/:dateKey/nutrition/submit", "bearer"],
      ["post", "/daily-journals/:dateKey/submit", "bearer"],
      ["post", "/exercise-suggestions", "bearer"],
      ["post", "/f1-customers", "bearer"],
      ["post", "/f1-customers/:id/intake/submit", "bearer"],
      ["post", "/f1-customers/:id/prediction", "bearer"],
      ["post", "/f1-customers/:id/report", "bearer"],
      ["post", "/f1-customers/:id/restore", "bearer"],
      ["post", "/f1-customers/:id/stage-photos/:stage/projections", "bearer"],
      ["post", "/me/contracts/:id/download", "bearer"],
      ["post", "/me/contracts/:id/sign", "bearer"],
      ["post", "/me/contracts/:id/view", "bearer"],
      ["post", "/meal-photos", "bearer"],
      ["post", "/meal-plan-suggestions", "bearer"],
      ["post", "/meal-scans", "bearer"],
      ["post", "/notifications/:notificationId/read", "bearer"],
      ["post", "/notifications/read-all", "bearer"],
      ["post", "/practice-center/messages", "bearer"],
      ["post", "/saved-meal-plans", "bearer"],
      ["post", "/saved-meal-plans/:id/archive", "bearer"],
      ["post", "/saved-meal-plans/:id/revisions", "bearer"],
      ["post", "/self-assessments/:id/submit", "bearer"],
      ["post", "/training-bookings", "bearer"],
      ["post", "/weekly-checkins/:weekStartDateKey/corrections", "bearer"],
      ["post", "/weekly-checkins/:weekStartDateKey/submit", "bearer"],
      ["put", "/ai-memories/me", "bearer"],
      ["put", "/ai-memories/me/:kind", "bearer"],
      ["put", "/check-ins/:id", "bearer"],
      ["put", "/coach-body-assessments/:clientId/:weekStartDateKey", "bearer"],
      ["put", "/coach-contracts/:id", "bearer"],
      ["put", "/coach-habits/:id", "bearer"],
      ["put", "/coach-online-workouts/:clientId/:dateKey", "bearer"],
      ["put", "/coach-packages/:id", "bearer"],
      ["put", "/coach-schedules/:id", "bearer"],
      ["put", "/coach-wellness-targets/:clientId", "bearer"],
      ["put", "/coach-workout-plans/:id", "bearer"],
      ["put", "/coach-workout-plans/:id/assessment", "bearer"],
      ["put", "/coaching-habits/:id", "bearer"],
      ["put", "/daily-journals/:dateKey", "bearer"],
      ["put", "/daily-journals/:dateKey/meals/:entryId", "bearer"],
      ["put", "/daily-journals/:dateKey/nutrition/assignment", "bearer"],
      ["put", "/exercises/:exerciseId/reviews/me", "bearer"],
      ["put", "/f1-customers/:id/assessment", "bearer"],
      ["put", "/f1-customers/:id/phase-reviews/:stage", "bearer"],
      ["put", "/f1-customers/:id/phase-reviews/:stage/goals", "bearer"],
      ["put", "/f1-customers/:id/photos/:view", "bearer"],
      ["put", "/f1-customers/:id/plan-mode", "bearer"],
      ["put", "/f1-customers/:id/stage-design", "bearer"],
      ["put", "/f1-customers/:id/stage-photos/:stage/:view", "bearer"],
      ["put", "/f1-customers/:id/test-permission", "bearer"],
      ["put", "/me/avatar", "bearer"],
      ["put", "/meal-plan-preferences/me", "bearer"],
      ["put", "/notifications/preferences", "bearer"],
      ["put", "/online-workouts/:dateKey/exercises/:exerciseId/note", "bearer"],
      ["put", "/online-workouts/:dateKey/exercises/:exerciseId/video", "bearer"],
      ["put", "/push-devices/current", "bearer"],
      ["put", "/recipe-bookmarks/:id", "bearer"],
      ["put", "/recipes/:recipeId/reviews/me", "bearer"],
      ["put", "/self-assessments/me/draft", "bearer"],
      ["put", "/training-bookings/:id", "bearer"],
      ["put", "/weekly-checkins/:weekStartDateKey", "bearer"],
    ]);
    const deletion = writes.find(({ v1Policy }) => v1Policy.path === "/me");
    const chain = deletion.route.stack.map(step => step.handle);
    const auth = chain.indexOf(protectCookieOrBearer);
    expect(auth).toBeGreaterThan(0);
    app.delete("/me", ...chain.slice(auth + 1, -1), (_req, res) => res.sendStatus(204));
    const response = await request(app).delete("/me");
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("CSRF_TOKEN_MISSING");
  });

  // Quét và nạp toàn bộ router có thể vượt 30 giây khi chạy đồng thời cả bộ kiểm thử trên Windows.
  it("keeps all mounted writes covered by the policy or the three documented exceptions", { timeout: 120_000 }, async () => {
    const { totals, declarations } = await repositoryTotals(exceptions);
    console.info("CSRF policy totals", totals);
    expect(declarations).toHaveLength(totals.writes);
    console.info("Multipart upload exports", uploadExportCount);
    for (const { method, fullPath, file, chain } of declarations) {
      const label = method + " " + fullPath + " (" + file + ")";
      const exception = exceptions.find(entry => entry.method === method && entry.path === fullPath);
      if (exception) {
        expect(chain, label).toContain(exception.limiter);
        expect(chain, label).not.toContain(protect);
        expect(chain, label).not.toContain(optionalAuth);
        continue;
      }
      const first = chain.find(fn => fn === csrfProtection || isMultipartStep(fn));
      expect(first, isMultipartStep(first) ? label + ": multipart before CSRF" : label).toBe(csrfProtection);
    }
    expect(totals.writes).toBeGreaterThan(200);
    expect(totals.exceptions).toBe(exceptions.length);
    expect(totals.protected).toBe(totals.writes - exceptions.length);
  });
});
