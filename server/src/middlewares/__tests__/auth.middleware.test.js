import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { optionalAuth } from "../optionalAuth.js";
import { getMetricsSnapshot, resetMetricsForTests } from "../../observability/metrics.js";

import {
  setupTestDB,
  teardownTestDB,
  clearCollections,
  createTestUser,
  createTestApp,
  withAuth,
  TEST_JWT_SECRET,
} from "../../__tests__/setup.js";

import { protect, requireRoles } from "../auth.middleware.js";

// =============================================================================
// Integration Test: Auth Middleware
// Test trực tiếp middleware với Express app + MongoDB in-memory
// =============================================================================

let app;

beforeAll(async () => {
  await setupTestDB();

  app = createTestApp();
  app.get("/test/optional", optionalAuth, (req, res) => {
    res.json({ user: req.user ?? null });
  });

  // Mount test route protected by middleware
  app.get("/test/protected", protect, (req, res) => {
    res.json({ success: true, user: req.user });
  });

  app.get(
    "/test/admin-only",
    protect,
    requireRoles("admin"),
    (req, res) => {
      res.json({ success: true, message: "Admin access" });
    }
  );

  app.get(
    "/test/trainer-or-admin",
    protect,
    requireRoles("admin", "trainer"),
    (req, res) => {
      res.json({ success: true, message: "Trainer/Admin access" });
    }
  );
});

afterEach(async () => {
  resetMetricsForTests();
  await clearCollections();
});

afterAll(async () => {
  await teardownTestDB();
});

describe("protect middleware", () => {
  it("cho phép request với valid JWT → set req.user", async () => {
    const { accessToken } = await createTestUser({ role: "user" });

    const res = await request(app)
      .get("/test/protected")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.role).toBe("user");
  });

  it("trả 401 khi không có accessToken cookie", async () => {
    const res = await request(app).get("/test/protected");

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body).toMatchObject({ code: "AUTH_REQUIRED", message: "Bạn cần đăng nhập để tiếp tục." });
  });

  it("trả 401 khi JWT đã hết hạn", async () => {
    const { user } = await createTestUser();

    const expiredToken = jwt.sign(
      { id: user._id, role: user.role },
      TEST_JWT_SECRET,
      { expiresIn: "0s" } // Hết hạn ngay lập tức
    );

    const res = await request(app)
      .get("/test/protected")
      .set("Cookie", [`accessToken=${expiredToken}`]);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: "SESSION_INVALID", message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." });
  });

  it("trả 401 khi JWT bị giả mạo (sai secret)", async () => {
    const fakeToken = jwt.sign(
      { id: "fake-id", role: "admin" },
      "wrong-secret-key",
      { expiresIn: "15m" }
    );

    const res = await request(app)
      .get("/test/protected")
      .set("Cookie", [`accessToken=${fakeToken}`]);

    expect(res.status).toBe(401);
  });

  it("trả 401 khi user không tồn tại trong DB", async () => {
    // Tạo token với ID không tồn tại
    const fakeUserId = "507f1f77bcf86cd799439011";
    const tokenForGhost = jwt.sign(
      { id: fakeUserId, role: "user" },
      TEST_JWT_SECRET,
      { expiresIn: "15m" }
    );

    const res = await request(app)
      .get("/test/protected")
      .set("Cookie", [`accessToken=${tokenForGhost}`]);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: "ACCOUNT_NOT_FOUND" });
    expect(res.body.message).not.toMatch(/token|server|API/i);
  });
});

describe("access session binding", () => {
  const check = (path, token) => withAuth(request(app).get("/test/" + path), token);

  async function expectInvalid(token) {
    const required = await check("protected", token);
    expect(required.status).toBe(401);
    expect(required.body).toEqual({
      success: false,
      code: "SESSION_INVALID",
      message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
    });
    const optional = await check("optional", token);
    expect(optional.status).toBe(200);
    expect(optional.body.user).toBeNull();
  }

  it("uses the database role in both middlewares for a valid session", async () => {
    const { user, accessToken } = await createTestUser();
    const { sid } = jwt.decode(accessToken);
    expect(mongoose.isObjectIdOrHexString(sid)).toBe(true);
    const token = jwt.sign({ id: user._id, sid, role: "admin" }, TEST_JWT_SECRET);
    for (const path of ["protected", "optional"]) {
      expect((await check(path, token)).body.user).toEqual({ id: String(user._id), role: "user" });
    }
    expect(getMetricsSnapshot().counters["auth.access_without_session"]).toBe(0);
  });

  it("accepts and counts each transitional access without sid", async () => {
    const { user } = await createTestUser();
    const token = jwt.sign({ id: user._id }, TEST_JWT_SECRET, { expiresIn: "15m" });
    for (const path of ["protected", "optional"]) {
      expect((await check(path, token)).body.user).toEqual({ id: String(user._id), role: "user" });
    }
    expect(getMetricsSnapshot().counters["auth.access_without_session"]).toBe(2);
  });

  it("rejects malformed, missing-in-storage and cross-user session ids", async () => {
    const { user } = await createTestUser();
    const other = await createTestUser({ email: "other-session@example.com" });
    const otherSid = jwt.decode(other.accessToken).sid;
    for (const sid of [null, "", "invalid", new mongoose.Types.ObjectId().toString(), otherSid]) {
      await expectInvalid(jwt.sign({ id: user._id, sid }, TEST_JWT_SECRET));
    }
  });

  it.each(["revokedAt", "idleExpiresAt", "absoluteExpiresAt"])(
    "invalidates both paths when %s is in the past",
    async (field) => {
      const { user, accessToken } = await createTestUser();
      await mongoose.connection.collection("authsessions").updateOne(
        { userId: user._id },
        { $set: { [field]: new Date(Date.now() - 1000) } },
      );
      await expectInvalid(accessToken);
    },
  );

  it("requires HS256 even for transitional access", async () => {
    const { user } = await createTestUser();
    await expectInvalid(jwt.sign({ id: user._id }, TEST_JWT_SECRET, { algorithm: "HS384" }));
  });
});

describe("requireRoles middleware", () => {
  it("admin truy cập được route admin-only", async () => {
    const { accessToken } = await createTestUser({ role: "admin" });

    const res = await request(app)
      .get("/test/admin-only")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Admin access");
  });

  it("user bị chặn khỏi route admin-only → 403", async () => {
    const { accessToken } = await createTestUser({ role: "user" });

    const res = await request(app)
      .get("/test/admin-only")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "FORBIDDEN", message: "Bạn không có quyền thực hiện thao tác này." });
  });

  it("trainer bị chặn khỏi route admin-only → 403", async () => {
    const { accessToken } = await createTestUser({ role: "trainer" });

    const res = await request(app)
      .get("/test/admin-only")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(403);
  });

  it("trainer truy cập được route trainer-or-admin", async () => {
    const { accessToken } = await createTestUser({ role: "trainer" });

    const res = await request(app)
      .get("/test/trainer-or-admin")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(200);
  });

  it("user bị chặn khỏi route trainer-or-admin → 403", async () => {
    const { accessToken } = await createTestUser({ role: "user" });

    const res = await request(app)
      .get("/test/trainer-or-admin")
      .set("Cookie", [`accessToken=${accessToken}`]);

    expect(res.status).toBe(403);
  });
});
