import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  authLimiter, globalLimiter, savedMealPlanMutationLimiter, scheduleMutationLimiter,
} from "../../../middlewares/rateLimit.js";
import { v1Router } from "../index.js";

// Kiểm tra từng bộ đếm riêng để một giới hạn thấp hơn không che lỗi của giới hạn kế tiếp.
const paths = new Map([
  [globalLimiter, "/api/v1/me"],
  [authLimiter, "/api/v1/auth/refresh"],
]);
for (const { route } of v1Router.stack) {
  for (const { handle } of route.stack) {
    if (typeof handle.resetKey === "function" && !paths.has(handle)) {
      paths.set(handle, "/api/v1" + route.path);
    }
  }
}

async function exceed(limiter, path) {
  const app = express();
  const userId = "test-limiter-user";
  const ip = "192.0.2.41";
  app.set("trust proxy", 1);
  app.use((req, _res, next) => {
    req.user = { id: userId };
    next();
  });
  app.use(limiter);
  // Lỗi 400 cũng được tính vào hạn mức xác thực.
  app.use((req, res) => res.status(400).json({ remaining: req.rateLimit.remaining }));
  const send = () => request(app).post(path).set("X-Forwarded-For", ip);
  try {
    const first = await send().expect(400);
    expect(first.body.remaining).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < first.body.remaining; i++) await send().expect(400);
    return await send().expect(429);
  } finally {
    await limiter.resetKey(ip);
    await limiter.resetKey(userId);
  }
}

describe("phản hồi khi vượt giới hạn", () => {
  const cases = Array.from(paths, ([limiter, path]) => ({ limiter, path }));
  it.each(cases)("trả lỗi v1 có mã và thông báo tại $path (#%#)", async ({ limiter, path }) => {
    const { body } = await exceed(limiter, path);
    expect(body).toMatchObject({
      success: false, code: expect.stringMatching(/\S/), message: expect.stringMatching(/\S/),
    });
    expect(body.message).not.toMatch(/meal plan/i);
    if (limiter === scheduleMutationLimiter || limiter === savedMealPlanMutationLimiter) {
      expect(body.code).toBe("RATE_LIMITED");
    }
  });

  it.each([
    ["/api/training-bookings", scheduleMutationLimiter, "Quá nhiều thay đổi lịch tập. Vui lòng thử lại sau."],
    ["/api/saved-meal-plans", savedMealPlanMutationLimiter, "Quá nhiều thay đổi meal plan. Vui lòng thử lại sau."],
  ])("giữ nguyên phản hồi web %s", async (path, limiter, message) => {
    const { body } = await exceed(limiter, path);
    expect(body).toEqual({ success: false, message });
  });
});
