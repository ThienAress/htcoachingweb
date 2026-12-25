import { describe, expect, it } from "vitest";

import { TODAY_PLATFORM_API_PREFIXES } from "../../config/todayPlatform.js";
import { scanServerEntry } from "./apiNamingScan.js";
import { v1Router } from "../v1/index.js";
import {
  clientApiPaths,
  collectClientApiPaths,
  collectServerApiPaths,
  isMountedPath,
  serverApiPaths,
  unmountedPaths,
} from "./prefixCoverageScan.js";

// Cổng kiểm chéo: nhiều chỗ bám vào một tiền tố /api (rate limiter, cổng auth, cổng tính năng "Today Platform", URL do server tự dựng,
// đường dẫn trong client). Đổi tên tiền tố ở bảng mount mà quên một trong các chỗ đó sẽ làm mất chốt chặn hoặc gọi vào đường không tồn tại.
// Test này làm CI đỏ ngay khi một chỗ bám trỏ vào tiền tố không còn được mount.
const { mounts, guards, inlineRoutes } = scanServerEntry();
const mountPrefixes = [...mounts.map((mount) => mount.prefix), ...inlineRoutes.map((route) => route.path)];
// v1Router được import theo tên và có cổng chính sách riêng cho từng endpoint.
for (const { prefix, guard } of guards) {
  if (guard === "v1Router") mountPrefixes.push(prefix);
}
const guardedBy = (prefix) =>
  guards
    .filter((guard) => guard.prefix === prefix && /Limiter$|^require\w+/.test(guard.guard))
    .map((guard) => guard.guard)
    .sort();

describe("prefixes that other code depends on", () => {
  it("mounts every declared v1 operation, including coach check-ins", () => {
    const paths = v1Router.stack.map(({ v1Policy }) => "/api/v1" + v1Policy.path);
    expect(paths).toContain("/api/v1/check-ins");
    expect(paths).toContain("/api/v1/coach-clients");
    expect(paths).toContain("/api/v1/coach-clients/:clientId");
    expect(paths).toContain("/api/v1/coach-clients/:clientId/photos/:photoId/url");
    expect(paths).toContain("/api/v1/coach-clients/:clientId/workout-plans");
    expect(paths).toContain("/api/v1/coach-clients/:clientId/workout-plans/:planId");
    expect(paths).toContain("/api/v1/coach-clients/:clientId/body-assessments");
    expect(paths).toContain("/api/v1/coach-schedules");
    expect(paths).toContain("/api/v1/coach-habits");
    expect(paths).toContain("/api/v1/coach-body-assessments/:clientId");
    expect(paths).toContain("/api/v1/coach-online-workouts/:clientId/:dateKey");
    expect(paths).toContain("/api/v1/online-workouts/:dateKey");
    expect(paths).toContain("/api/v1/self-assessments/me/draft");
    expect(paths).toContain("/api/v1/coach-wellness-targets/:clientId");
    expect(paths).toContain("/api/v1/ai-conversations/:id/reports");
    expect(paths).toContain("/api/v1/ai-chat-capabilities");
    expect(paths).toContain("/api/v1/ai-conversations");
    expect(paths).toContain("/api/v1/ai-conversations/:id");
    expect(paths).toContain("/api/v1/ai-messages");
    expect(paths).toContain("/api/v1/meal-plan-preferences/me");
    expect(paths).toContain("/api/v1/meal-plan-suggestions");
    expect(paths).toContain("/api/v1/saved-meal-plans");
    expect(paths).toContain("/api/v1/saved-meal-plans/:id");
    expect(paths).toContain("/api/v1/recipes/filters");
    expect(paths).toContain("/api/v1/recipes/:slug");
    expect(paths).toContain("/api/v1/workout-plans/me");
    expect(paths).toContain("/api/v1/workout-plans/:id");
    expect(paths).toContain("/api/v1/exercises");
    expect(paths).toContain("/api/v1/exercises/:id");
    expect(paths).toContain("/api/v1/exercises/:exerciseId/reviews");
    expect(paths).toContain("/api/v1/exercises/:exerciseId/reviews/me");
    expect(paths).toContain("/api/v1/recipes/:recipeId/reviews");
    expect(paths).toContain("/api/v1/recipes/:recipeId/reviews/me");
    expect(paths).toContain("/api/v1/recipe-bookmarks");
    expect(paths).toContain("/api/v1/recipe-bookmarks/:id");
    expect(paths).toContain("/api/v1/exercise-suggestions");
    expect(paths).toContain("/api/v1/training-bookings/me");
    expect(paths).toContain("/api/v1/training-bookings/busy-times");
    expect(paths).toContain("/api/v1/training-bookings");
    expect(paths).toContain("/api/v1/training-bookings/:id");
    expect(paths).toContain("/api/v1/coach-meals");
    expect(paths).toContain("/api/v1/coach-meals/:journalId");
    expect(paths).toContain("/api/v1/coach-meals/:journalId/comments");
    expect(paths).toContain("/api/v1/coach-meals/:journalId/read");
    expect(paths).toContain("/api/v1/coach-meals/:journalId/photos/:photoId/url");
    expect(paths).toContain("/api/v1/meal-scans");
    expect(paths).toContain("/api/v1/meal-scan-quotas/me");
    expect(unmountedPaths(paths, mountPrefixes)).toEqual([]);
  });

  it("reads the real mount table (guards the scanner itself)", () => {
    expect(mounts.length).toBeGreaterThan(40);
    expect(mountPrefixes).toContain("/api/orders");
    expect(mountPrefixes).toContain("/api/me/wallet");
  });

  it("keeps the rate limiters and the auth gate on the prefixes the project relies on", () => {
    expect(guardedBy("/api")).toEqual(["globalLimiter"]);
    expect(guardedBy("/api/auth")).toEqual(["authLimiter", "requireAuthCutoverOpen"]);
    expect(guardedBy("/api/v1/auth")).toEqual(["authLimiter", "requireAuthCutoverOpen"]);
    expect(mountPrefixes).toContain("/api/v1");
    expect(guardedBy("/api/orders")).toEqual(["apiLimiter"]);
    expect(guardedBy("/api/check-ins")).toEqual(["apiLimiter"]);
    expect(guardedBy("/api/contact-messages")).toEqual(["contactLimiter"]);
  });

  it("has a mounted router behind every guarded prefix", () => {
    const guardedPrefixes = guards.filter((guard) => /Limiter$|^require\w+/.test(guard.guard)).map((guard) => guard.prefix);

    expect(unmountedPaths(guardedPrefixes, mountPrefixes)).toEqual([]);
  });

  it("has a mounted router behind every Today Platform feature-gate prefix", () => {
    expect(TODAY_PLATFORM_API_PREFIXES.length).toBeGreaterThan(0);
    expect(unmountedPaths(TODAY_PLATFORM_API_PREFIXES, mountPrefixes)).toEqual([]);
    for (const prefix of TODAY_PLATFORM_API_PREFIXES) {
      expect(mountPrefixes, `${prefix} must be mounted exactly, not as a sub-path`).toContain(prefix);
    }
  });

  it("builds only URLs that point at a mounted prefix (server side)", () => {
    const found = collectServerApiPaths();
    const missing = unmountedPaths(found.map((item) => item.apiPath), mountPrefixes);

    expect(found.length).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });

  it("calls only mounted prefixes from the client services", () => {
    const found = collectClientApiPaths();
    const missing = unmountedPaths(found.map((item) => item.apiPath), mountPrefixes);

    expect(found.length).toBeGreaterThan(200);
    expect(missing).toEqual([]);
  });
});

describe("the cross-check detects a rename that forgot a dependant", () => {
  const afterRename = mountPrefixes.map((prefix) => (prefix === "/api/orders" ? "/api/order-list" : prefix));

  it("flags the rate limiter that still points at the old prefix", () => {
    expect(unmountedPaths(["/api/orders"], afterRename)).toEqual(["/api/orders"]);
    expect(unmountedPaths(["/api/check-ins"], afterRename)).toEqual([]);
  });

  it("flags a client call and a server-built URL that still use the old prefix", () => {
    expect(unmountedPaths(clientApiPaths('api.get("/orders/me")'), afterRename)).toEqual(["/api/orders/me"]);
    expect(unmountedPaths(serverApiPaths('const link = `/api/orders/${id}`;'), afterRename)).toEqual(["/api/orders"]);
  });

  it("accepts sub-paths and ignores comments", () => {
    expect(isMountedPath("/api/orders/123/approve", mountPrefixes)).toBe(true);
    expect(serverApiPaths("// see /api/orders/old\nconst x = 1;")).toEqual([]);
    expect(clientApiPaths("// api.get('/gone')")).toEqual([]);
  });
});
