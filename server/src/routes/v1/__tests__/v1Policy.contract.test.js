import { readFileSync } from "node:fs";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { protect } from "../../../middlewares/auth.middleware.js";
import { checkV1Credentials, protectBearer, protectCookieOrBearer } from "../../../middlewares/bearerAuth.js";
import { coachingFeedbackUploadLimiter } from "../../../middlewares/coachingUpload.js";
import { csrfProtection } from "../../../middlewares/csrf.js";
import { coachingHabitMutationLimiter, progressReadLimiter, weeklyCheckinMutationLimiter } from "../../../middlewares/rateLimit.js";
import { avatarUploadLimiter, pushDeviceMutationLimiter, dailyJournalMutationLimiter, coachingCommentMutationLimiter, mealPhotoUploadLimiter } from "../../../middlewares/rateLimit.js";
import { contractMutationLimiter, orderMutationLimiter, savedMealPlanMutationLimiter, scheduleMutationLimiter } from "../../../middlewares/rateLimit.js";
import {
  exerciseReviewMutationLimiter, exerciseSuggestionLimiter, recipeReviewMutationLimiter,
} from "../../../middlewares/rateLimit.js";
import { aiChatLimiter, mealScanLimiter } from "../../../middlewares/aiRateLimit.js";
import {
  apiLimiter, authLimiter, f1PhotoUploadLimiter, f1PlanGenerationLimiter, f1StageProjectionLimiter, notificationMutationLimiter,
  todayDashboardReadLimiter,
  v1IpLimiter, v1ReadLimiter, v1WriteLimiter, wellnessTargetMutationLimiter,
} from "../../../middlewares/rateLimit.js";
import { findNamingViolations } from "../../__tests__/apiNamingScan.js";
import { defineRoute } from "../defineRoute.js";
import { v1Router, assertV1RoutePolicies } from "../index.js";

const expected = {
  "GET /exercises/:exerciseId/reviews": "bearer",
  "PUT /exercises/:exerciseId/reviews/me": "bearer",
  "DELETE /exercises/:exerciseId/reviews/me": "bearer",
  "GET /recipes/:recipeId/reviews": "bearer",
  "PUT /recipes/:recipeId/reviews/me": "bearer",
  "DELETE /recipes/:recipeId/reviews/me": "bearer",
  "GET /recipe-bookmarks": "bearer",
  "PUT /recipe-bookmarks/:id": "bearer",
  "DELETE /recipe-bookmarks/:id": "bearer",
  "POST /exercise-suggestions": "bearer",
  "GET /coach-clients": "bearer",
  "GET /coach-clients/:clientId": "bearer",
  "GET /coach-clients/:clientId/photos/:photoId/url": "bearer",
  "GET /coach-clients/:clientId/workout-plans": "bearer",
  "GET /coach-clients/:clientId/workout-plans/:planId": "bearer",
  "GET /coach-clients/:clientId/body-assessments": "bearer",
  "GET /coach-attention-items/:clientId": "bearer",
  "GET /coach-schedules": "bearer",
  "GET /coach-schedules/busy-times": "bearer",
  "POST /coach-schedules": "bearer",
  "PUT /coach-schedules/:id": "bearer",
  "DELETE /coach-schedules/:id": "bearer",
  "GET /coach-workout-plans": "bearer",
  "POST /coach-workout-plans": "bearer",
  "GET /coach-workout-plans/:id": "bearer",
  "PUT /coach-workout-plans/:id": "bearer",
  "DELETE /coach-workout-plans/:id": "bearer",
  "PUT /coach-workout-plans/:id/assessment": "bearer",
  "POST /coach-workout-plans/:id/duplicate": "bearer",
  "GET /coach-workout-plans/:id/comments": "bearer",
  "POST /coach-workout-plans/:id/comments": "bearer",
  "POST /coach-demo-videos": "bearer",
  "GET /coach-packages": "bearer",
  "POST /coach-packages": "bearer",
  "GET /coach-packages/:id": "bearer",
  "PUT /coach-packages/:id": "bearer",
  "GET /coach-contracts": "bearer",
  "POST /coach-contracts": "bearer",
  "GET /coach-contracts/available-packages": "bearer",
  "GET /coach-contracts/:id": "bearer",
  "PUT /coach-contracts/:id": "bearer",
  "POST /coach-contracts/:id/send": "bearer",
  "POST /coach-contracts/:id/cancel": "bearer",
  "GET /coach-contracts/:id/pdf": "bearer",
  "GET /me/contracts": "bearer",
  "GET /me/contracts/:id": "bearer",
  "POST /me/contracts/:id/view": "bearer",
  "POST /me/contracts/:id/sign": "bearer",
  "POST /me/contracts/:id/download": "bearer",
  "GET /coach-online-workouts": "bearer",
  "GET /coach-online-workouts/:clientId/:dateKey": "bearer",
  "PUT /coach-online-workouts/:clientId/:dateKey": "bearer",
  "DELETE /coach-online-workouts/:clientId/:dateKey": "bearer",
  "GET /coach-online-workouts/:clientId/:dateKey/comments": "bearer",
  "POST /coach-online-workouts/:clientId/:dateKey/comments": "bearer",
  "GET /f1-customers": "bearer",
  "POST /f1-customers": "bearer",
  "GET /deleted-f1-customers": "bearer",
  "GET /f1-customers/:id": "bearer",
  "DELETE /f1-customers/:id": "bearer",
  "POST /f1-customers/:id/restore": "bearer",
  "GET /f1-customers/:id/intake": "bearer",
  "PATCH /f1-customers/:id/intake": "bearer",
  "POST /f1-customers/:id/intake/submit": "bearer",
  "PUT /f1-customers/:id/test-permission": "bearer",
  "GET /f1-customers/:id/assessment": "bearer",
  "PUT /f1-customers/:id/assessment": "bearer",
  "GET /f1-customers/:id/phase-reviews": "bearer",
  "PUT /f1-customers/:id/phase-reviews/:stage": "bearer",
  "DELETE /f1-customers/:id/phase-reviews/:stage": "bearer",
  "PUT /f1-customers/:id/phase-reviews/:stage/goals": "bearer",
  "GET /f1-customers/:id/photos": "bearer",
  "PUT /f1-customers/:id/photos/:view": "bearer",
  "DELETE /f1-customers/:id/photos/:view": "bearer",
  "GET /f1-customers/:id/photos/:view/url": "bearer",
  "GET /f1-customers/:id/prediction": "bearer",
  "POST /f1-customers/:id/prediction": "bearer",
  "GET /f1-customers/:id/stage-photos/:stage": "bearer",
  "PUT /f1-customers/:id/stage-photos/:stage/:view": "bearer",
  "GET /f1-customers/:id/stage-photos/:stage/:photo/url": "bearer",
  "POST /f1-customers/:id/stage-photos/:stage/projections": "bearer",
  "GET /f1-customers/:id/summary": "bearer",
  "GET /f1-customers/:id/stage-design": "bearer",
  "PUT /f1-customers/:id/stage-design": "bearer",
  "GET /f1-customers/:id/stage-design/suggestion": "bearer",
  "PUT /f1-customers/:id/plan-mode": "bearer",
  "GET /f1-customers/:id/report": "bearer",
  "POST /f1-customers/:id/report": "bearer",
  "GET /self-assessments": "bearer",
  "GET /self-assessments/me": "bearer",
  "PUT /self-assessments/me/draft": "bearer",
  "POST /self-assessments/:id/submit": "bearer",
  "GET /online-workouts": "bearer",
  "GET /online-workouts/:dateKey": "bearer",
  "PUT /online-workouts/:dateKey/exercises/:exerciseId/note": "bearer",
  "PUT /online-workouts/:dateKey/exercises/:exerciseId/video": "bearer",
  "DELETE /online-workouts/:dateKey/exercises/:exerciseId/video": "bearer",
  "GET /coach-body-assessments/:clientId": "bearer",
  "PUT /coach-body-assessments/:clientId/:weekStartDateKey": "bearer",
  "POST /coach-body-assessments/:clientId/:weekStartDateKey/publish": "bearer",
  "GET /coach-wellness-targets/:clientId": "bearer",
  "PUT /coach-wellness-targets/:clientId": "bearer",
  "GET /coach-habits": "bearer",
  "POST /coach-habits": "bearer",
  "PUT /coach-habits/:id": "bearer",
  "POST /coach-habits/:id/archive": "bearer",
  "DELETE /ai-conversations": "bearer",
  "DELETE /ai-conversations/:id": "bearer",
  "POST /ai-conversations/:id/reports": "bearer",
  "POST /ai-conversations/:id/feedback": "bearer",
  "GET /practice-center": "bearer",
  "POST /practice-center/messages": "bearer",
  "GET /ai-memories/me": "bearer",
  "PUT /ai-memories/me": "bearer",
  "DELETE /ai-memories/me": "bearer",
  "PUT /ai-memories/me/:kind": "bearer",
  "DELETE /ai-memories/me/:kind": "bearer",
  "GET /ai-chat-capabilities": "bearer",
  "GET /ai-conversations": "bearer",
  "GET /ai-conversations/:id": "bearer",
  "POST /ai-messages": "bearer",
  "GET /meal-plan-preferences/me": "bearer",
  "PUT /meal-plan-preferences/me": "bearer",
  "DELETE /meal-plan-preferences/me": "bearer",
  "POST /meal-plan-suggestions": "bearer",
  "POST /saved-meal-plans": "bearer",
  "GET /saved-meal-plans/:id": "bearer",
  "PATCH /saved-meal-plans/:id": "bearer",
  "POST /saved-meal-plans/:id/revisions": "bearer",
  "POST /saved-meal-plans/:id/archive": "bearer",
  "GET /recipes/filters": "bearer",
  "GET /recipes/:slug": "bearer",
  "GET /workout-plans/me": "bearer",
  "GET /workout-plans/:id": "bearer",
  "GET /exercises": "bearer",
  "GET /exercises/:id": "bearer",
  "GET /training-bookings/me": "bearer",
  "GET /training-bookings/busy-times": "bearer",
  "POST /training-bookings": "bearer",
  "PUT /training-bookings/:id": "bearer",
  "DELETE /training-bookings/:id": "bearer",
  "GET /meal-scan-quotas/me": "bearer",
  "POST /meal-scans": "bearer",
  "GET /coach-capabilities": "bearer",
  "GET /coach-meals": "bearer",
  "GET /coach-meals/:journalId": "bearer",
  "GET /coach-meals/:journalId/photos/:photoId/url": "bearer",
  "POST /coach-meals/:journalId/read": "bearer",
  "GET /coach-meals/:journalId/comments": "bearer",
  "POST /coach-meals/:journalId/comments": "bearer",
  "GET /orders/checkin-options": "bearer",
  "GET /check-ins": "bearer",
  "POST /check-ins": "bearer",
  "PUT /check-ins/:id": "bearer",
  "DELETE /check-ins/:id": "bearer",
  "GET /weekly-checkins/me": "bearer",
  "GET /weekly-checkins/:weekStartDateKey": "bearer",
  "PUT /weekly-checkins/:weekStartDateKey": "bearer",
  "POST /weekly-checkins/:weekStartDateKey/submit": "bearer",
  "POST /weekly-checkins/:weekStartDateKey/corrections": "bearer",
  "GET /weekly-checkins/:weekStartDateKey/revisions": "bearer",
  "GET /progress": "bearer",
  "GET /body-assessments": "bearer",
  "GET /daily-journals/:dateKey": "bearer",
  "PUT /daily-journals/:dateKey": "bearer",
  "POST /daily-journals/:dateKey/submit": "bearer",
  "POST /daily-journals/:dateKey/corrections": "bearer",
  "GET /daily-journals/:dateKey/timeline": "bearer",
  "GET /wellness-targets/me": "bearer",
  "GET /coaching-habits/me": "bearer",
  "POST /coaching-habits": "bearer",
  "PUT /coaching-habits/:id": "bearer",
  "POST /coaching-habits/:id/status": "bearer",
  "PUT /push-devices/current": "bearer",
  "DELETE /push-devices/current": "bearer",
  "POST /meal-photos": "bearer",
  "GET /meal-photos/:photoId/url": "bearer",
  "GET /daily-journals/:dateKey/nutrition": "bearer",
  "PUT /daily-journals/:dateKey/meals/:entryId": "bearer",
  "PUT /daily-journals/:dateKey/nutrition/assignment": "bearer",
  "POST /daily-journals/:dateKey/nutrition/submit": "bearer",
  "GET /saved-meal-plans": "bearer",
  "GET /foods": "bearer",
  "GET /recipes": "bearer",
  "GET /coaching-comments/:targetType/:targetId": "bearer",
  "POST /coaching-comments": "bearer",
  "PATCH /coaching-comments/:commentId": "bearer",
  "DELETE /coaching-comments/:commentId": "bearer",
  "POST /auth/google": "public",
  "POST /auth/browser": "public",
  "POST /auth/apple": "public",
  "POST /auth/refresh": "public",
  "POST /auth/reauthentications": "bearer",
  "POST /auth/identities/apple": "bearer",
  "POST /auth/logout": "bearer",
  "GET /me": "cookie|bearer",
  "GET /auth/sessions": "cookie|bearer",
  "DELETE /auth/sessions/:id": "cookie|bearer",
  "DELETE /auth/sessions": "cookie|bearer",
  "GET /today/prompt-eligibility": "bearer",
  "GET /today/:dateKey": "bearer",
  "GET /me/training": "bearer",
  "GET /me/packages": "bearer",
  "GET /notifications": "bearer",
  "POST /notifications/:notificationId/read": "bearer",
  "POST /notifications/read-all": "bearer",
  "GET /notifications/preferences": "bearer",
  "PUT /notifications/preferences": "bearer",
  "GET /me/deletion-preview": "cookie|bearer",
  "DELETE /me": "cookie|bearer",
  "PUT /me/avatar": "bearer",
  "GET /me/profile": "bearer",
  "PATCH /me/profile": "bearer",
};
// Web siết riêng việc tạo phân tích, dự đoán và ảnh F1; app phải giữ đúng các thao tác đó.
const f1Limits = {
  "POST /f1-customers/:id/prediction": f1PlanGenerationLimiter,
  "POST /f1-customers/:id/report": f1PlanGenerationLimiter,
  "PUT /f1-customers/:id/stage-design": f1PlanGenerationLimiter,
  "PUT /f1-customers/:id/phase-reviews/:stage/goals": f1PlanGenerationLimiter,
  "DELETE /f1-customers/:id/phase-reviews/:stage": f1PlanGenerationLimiter,
  "PUT /f1-customers/:id/photos/:view": f1PhotoUploadLimiter,
  "PUT /f1-customers/:id/stage-photos/:stage/:view": f1PhotoUploadLimiter,
  "POST /f1-customers/:id/stage-photos/:stage/projections": f1StageProjectionLimiter,
};
const handler = (_req, res) => res.status(200).json({ success: true, data: {} });
const validate = (_req, _res, next) => next();

describe("chính sách route v1", () => {
  it("dừng khởi động nếu thiếu khai báo, có route lồng trần hoặc thêm method sau đăng ký", () => {
    const router = express.Router();
    for (const auth of [undefined, "session", "cookie+bearer"]) {
      expect(() => defineRoute(router, { method: "post", path: "/items", auth, handler, validate })).toThrow();
    }
    const route = { method: "post", path: "/items", auth: "bearer", handler, validate };
    for (const userLimiter of [[], null, [v1WriteLimiter, null]]) {
      expect(() => defineRoute(router, { ...route, userLimiter })).toThrow();
    }
    expect(() => defineRoute(router, { ...route, auth: "public", userLimiter: [v1WriteLimiter] })).toThrow();
    expect(router.stack).toHaveLength(0);
    defineRoute(router, { method: "post", path: "/items", auth: "cookie", handler, validate });
    expect(() => assertV1RoutePolicies(router)).not.toThrow();
    const steps = router.stack[0].route.stack.map(({ handle }) => handle);
    expect(steps).toContain(protect);
    expect(steps).toContain(csrfProtection);
    router.stack[0].route.delete(handler);
    expect(() => assertV1RoutePolicies(router)).toThrow();
    const raw = express.Router();
    raw.post("/no-policy", handler);
    expect(() => assertV1RoutePolicies(raw)).toThrow();
    const nested = express.Router();
    nested.use("/child", raw);
    expect(() => assertV1RoutePolicies(nested)).toThrow();
  });

  it("đối chiếu mọi route thực, tên đường dẫn, phương thức và middleware", () => {
    expect(() => assertV1RoutePolicies(v1Router)).not.toThrow();
    expect(v1Router.stack).toHaveLength(Object.keys(expected).length);
    const actual = {};
    const operations = new Set();
    const names = [];
    for (const { route, v1Policy } of v1Router.stack) {
      const method = Object.keys(route.methods)[0].toUpperCase();
      const key = method + " " + route.path;
      const handlers = route.stack.map((step) => step.handle);
      actual[key] = v1Policy.auth;
      expect(handlers, key).not.toContain(apiLimiter);
      if (handlers.includes(v1IpLimiter)) {
        const accountLimiter = method === "GET" ? v1ReadLimiter : v1WriteLimiter;
        expect(v1Policy.auth, key).toBe("bearer");
        expect(handlers.indexOf(v1IpLimiter), key).toBeLessThan(handlers.indexOf(checkV1Credentials));
        expect(handlers.indexOf(checkV1Credentials), key).toBeLessThan(handlers.indexOf(protectBearer));
        expect(handlers.indexOf(accountLimiter), key).toBeGreaterThan(handlers.indexOf(protectBearer));
        expect(handlers.filter(step => step === v1ReadLimiter || step === v1WriteLimiter), key)
          .toEqual([accountLimiter]);
      }
      if (route.path.includes("f1-customers")) {
        const limits = handlers.filter(step => [f1PhotoUploadLimiter, f1PlanGenerationLimiter, f1StageProjectionLimiter].includes(step));
        expect(limits, key).toEqual(f1Limits[key] ? [f1Limits[key]] : []);
        if (limits.length) expect(handlers.indexOf(limits[0]), key).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
      }
      const review = route.path.includes("/reviews");
      if (review || route.path.startsWith("/recipe-bookmarks")) {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (review && method !== "GET") {
          const limiter = route.path.startsWith("/recipes/") ? recipeReviewMutationLimiter : exerciseReviewMutationLimiter;
          expect(handlers.indexOf(limiter)).toBeGreaterThan(handlers.indexOf(protectBearer));
          expect(handlers.indexOf(limiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      } else if (route.path.startsWith("/meal-plan-") || route.path.startsWith("/recipes/") ||
          route.path.startsWith("/saved-meal-plans/") || key === "POST /saved-meal-plans") {
        expect(handlers).toContain(method === "GET" ? v1IpLimiter : savedMealPlanMutationLimiter);
      } else if (key === "POST /exercise-suggestions") {
        expect(handlers).toContain(exerciseSuggestionLimiter);
      } else if (["/workout-plans", "/training-bookings", "/exercises"].some(prefix => route.path.startsWith(prefix))) {
        expect(handlers).toContain(method === "GET" ? v1IpLimiter : scheduleMutationLimiter);
      }
      if (route.path.startsWith("/coach-clients") || route.path.startsWith("/coach-schedules")) {
        if (route.path.startsWith("/coach-clients")) expect(method).toBe("GET");
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (method !== "GET") {
          expect(handlers.indexOf(scheduleMutationLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      }
      if (route.path.startsWith("/coach-habits") || route.path.startsWith("/coach-wellness-targets")) {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (method !== "GET") {
          const limiter = route.path.startsWith("/coach-habits") ? coachingHabitMutationLimiter : wellnessTargetMutationLimiter;
          expect(handlers.indexOf(limiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      }
      if (["/coach-online-workouts", "/online-workouts", "/self-assessments"].some(prefix => route.path.startsWith(prefix))) {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
      }
      if (route.path.startsWith("/coach-body-assessments")) {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (method !== "GET") {
          expect(handlers.indexOf(weeklyCheckinMutationLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      }
      if (route.path.startsWith("/coach-meals")) {
        const limiter = method === "GET" ? v1IpLimiter :
          route.path.endsWith("/read") ? notificationMutationLimiter : coachingCommentMutationLimiter;
        expect(handlers).toContain(limiter);
        expect(handlers.indexOf(limiter)).toBeLessThan(handlers.indexOf(protectBearer));
      }
      if (route.path.startsWith("/ai-")) {
        expect(handlers).toContain(v1IpLimiter);
        if (route.path === "/ai-messages") {
          expect(handlers.indexOf(aiChatLimiter)).toBeGreaterThan(handlers.indexOf(protectBearer));
          expect(handlers.indexOf(aiChatLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      }
      if (route.path === "/meal-scans" || route.path === "/meal-scan-quotas/me") {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (route.path === "/meal-scans") {
          expect(handlers.indexOf(mealScanLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
        }
      }
      if (["/coach-capabilities", "/orders/checkin-options", "/check-ins", "/check-ins/:id"].includes(route.path)) {
        expect(handlers).toContain(v1IpLimiter);
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
      }
      if (route.path.startsWith("/weekly-checkins") && method !== "GET") {
        expect(handlers).toContain(weeklyCheckinMutationLimiter);
      }
      if (route.path === "/progress") expect(handlers).toContain(progressReadLimiter);
      if (route.path.startsWith("/coaching-habits") && method !== "GET") {
        expect(handlers).toContain(coachingHabitMutationLimiter);
      }
      if (route.path === "/push-devices/current") {
        expect(handlers.indexOf(pushDeviceMutationLimiter)).toBeGreaterThan(handlers.indexOf(protectBearer));
      }
      if (key === "POST /meal-photos") {
        expect(handlers.indexOf(mealPhotoUploadLimiter)).toBeGreaterThan(handlers.indexOf(protectBearer));
      }
      if (key === "PUT /me/avatar") {
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        expect(handlers.indexOf(avatarUploadLimiter)).toBeGreaterThan(handlers.indexOf(protectBearer));
      }
      if (route.path.startsWith("/daily-journals/") && method !== "GET") {
        expect(handlers).toContain(dailyJournalMutationLimiter);
      }
      if (route.path.startsWith("/coaching-comments") && method !== "GET") {
        expect(handlers).toContain(coachingCommentMutationLimiter);
      }
      if (route.path.startsWith("/today/")) expect(handlers).toContain(todayDashboardReadLimiter);
      if (["/me/training", "/me/packages"].includes(route.path)) expect(handlers).toContain(v1IpLimiter);
      if (route.path.startsWith("/coach-packages")) {
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (method !== "GET") expect(handlers.indexOf(orderMutationLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
      }
      if (/^\/(coach|me\/)-?contracts/.test(route.path)) {
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        if (method !== "GET") expect(handlers.indexOf(contractMutationLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
      }
      if (route.path === "/coach-demo-videos") {
        expect(handlers.indexOf(v1IpLimiter)).toBeLessThan(handlers.indexOf(protectBearer));
        expect(handlers.indexOf(coachingFeedbackUploadLimiter)).toBeGreaterThan(handlers.indexOf(v1WriteLimiter));
      }
      if (route.path.startsWith("/notifications") && method !== "GET") {
        expect(handlers).toContain(notificationMutationLimiter);
      }
      operations.add(v1Policy.operation);
      names.push({ method, path: "/api" + route.path });
      if (v1Policy.auth === "cookie") {
        expect(handlers).toContain(protect);
        if (method !== "GET") expect(handlers).toContain(csrfProtection);
      } else if (v1Policy.auth === "bearer") {
        expect(handlers).toContain(protectBearer);
      } else if (v1Policy.auth === "cookie|bearer") {
        expect(handlers).toContain(protectCookieOrBearer);
      } else {
        expect(v1Policy.auth).toBe("public");
        expect(handlers).not.toContain(protect);
        expect(handlers).not.toContain(protectCookieOrBearer);
        expect(handlers).not.toContain(protectBearer);
      }
    }
    expect(actual).toEqual(expected);
    expect(operations.size).toBe(Object.keys(expected).length);
    expect(findNamingViolations(names)).toEqual([]);
  });

  it("gắn bộ giới hạn và bảo trì trước router, giữ đường web sau v1", () => {
    const entry = readFileSync(new URL("../../../../server.js", import.meta.url), "utf8");
    const limiter = entry.indexOf('app.use("/api/v1/auth", authLimiter);');
    const cutover = entry.indexOf('app.use("/api/v1/auth", requireAuthCutoverOpen);');
    const mounted = entry.indexOf('app.use("/api/v1", v1Router);');
    expect(cutover).toBeGreaterThan(0);
    expect(limiter).toBeGreaterThan(cutover);
    expect(mounted).toBeGreaterThan(limiter);
    expect(entry.indexOf("app.use(ensureCsrfCookie);")).toBeGreaterThan(mounted);
    expect(entry.indexOf('app.use("/api/auth", authRoutes);')).toBeGreaterThan(mounted);
  });

  it("tính lỗi làm mới từ body vào hạn mức dù ứng dụng không gửi cookie", async () => {
    const app = express();
    app.set("trust proxy", 1);
    app.use(cookieParser());
    app.use("/api/v1/auth", authLimiter);
    app.post("/api/v1/auth/refresh", (_req, res) => res.status(401).json({ success: false }));
    const attempt = () => request(app).post("/api/v1/auth/refresh").set("X-Forwarded-For", "192.0.2.22");
    for (let n = 0; n < 5; n++) expect((await attempt()).status).toBe(401);
    const limited = await attempt();
    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({ success: false, code: "RATE_LIMITED" });
  });
});
