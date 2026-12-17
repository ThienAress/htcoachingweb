import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";

import { logout, refreshTokenController } from "../../controllers/auth.controller.js";
import authRoutes from "../auth.routes.js";

vi.mock("../../controllers/auth.controller.js", () => ({
  refreshTokenController: vi.fn((_req, res) => res.sendStatus(204)),
  logout: vi.fn((_req, res) => res.sendStatus(204)),
}));

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);

beforeEach(() => {
  vi.stubEnv("AUTH_CUTOVER_MAINTENANCE", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe.each([
  ["/api/auth/refresh", refreshTokenController],
  ["/api/auth/logout", logout],
])("POST %s", (path, controller) => {
  it.each([
    ["missing", "CSRF_TOKEN_MISSING"],
    ["mismatched", "CSRF_TOKEN_INVALID"],
  ])("rejects %s CSRF before session handling", async (scenario, code) => {
    const post = request(app).post(path);
    const cookies = ["refreshToken=test-session"];
    if (scenario === "mismatched") {
      cookies.push("csrfToken=test-a");
      post.set("X-CSRF-Token", "test-b");
    }

    const response = await post.set("Cookie", cookies).send({});

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ success: false, code });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(refreshTokenController).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it("reaches the controller with matching CSRF values", async () => {
    const response = await request(app)
      .post(path)
      .set("Cookie", ["refreshToken=test-session", "csrfToken=test-a"])
      .set("X-CSRF-Token", "test-a")
      .send({});

    expect(response.status).toBe(204);
    expect(controller).toHaveBeenCalledOnce();
  });
});
